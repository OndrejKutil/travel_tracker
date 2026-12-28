/* Supabase (sign-in and the travel_* functions) and our own server (search, weather). */
import { CONFIG } from './config';
import { storage } from './storage';

export class SignedOut extends Error {
  constructor() {
    super('you were signed out. Sign in again.');
  }
}
/** No connection, or none that answers. */
export class Offline extends Error {
  constructor(message = 'you are offline') {
    super(message);
  }
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message = `HTTP ${status}`,
    public code?: string,
  ) {
    super(message);
  }
}

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
}

const SESSION = 'travel.session';
const USER = 'travel.user';
const PATIENCE = 20000;
let access: string | null = null;
let expires = Infinity;
let refreshing: Promise<void> | null = null;
/** Whose trips this tab shows. Another tab may have changed accounts since. */
let user = storage.get<string>(USER);
let turn = 0;
/** Goes up with every sign-in and sign-out, so an answer for the account before can be told apart. */
export const signInTurn = () => turn;

export const signedIn = () => !!storage.get<string>(SESSION);
/** What another tab did: signed out, or signed in as someone else. */
export const accountNow = () => {
  const there = storage.get<string>(USER);
  return !there ? 'none' : user && there !== user ? 'other' : 'same';
};

const claims = (token: string) => {
  try {
    const text = atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(text) as { sub?: string; email?: string };
  } catch {
    return null;
  }
};

/** The address of whoever is signed in, once the session was renewed here. */
export const emailNow = () => (access && claims(access)?.email) || '';

function store(s: Session) {
  access = s.access_token;
  expires = s.expires_in ? Date.now() + (s.expires_in - 30) * 1000 : Infinity;
  user = claims(s.access_token)?.sub || null;
  storage.set(USER, user);
  storage.set(SESSION, s.refresh_token);
}
/** Someone signed in here. */
export function takeSession(s: Session) {
  turn++;
  refreshing = null;
  store(s);
}

/* No request hangs for ever. */
async function call(url: string, init: RequestInit) {
  try {
    return await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(PATIENCE) });
  } catch (e) {
    const { name } = e as Error;
    if (name === 'TimeoutError') throw new Offline('no answer, the connection may be slow');
    throw name === 'AbortError' ? e : new Offline(navigator.onLine ? 'no answer' : undefined);
  }
}

async function tokens(grant: 'password' | 'refresh_token', body: object) {
  const r = await call(`${CONFIG.supabaseUrl}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return read<Session>(r);
}
export const signIn = async (email: string, password: string) =>
  takeSession(await tokens('password', { email, password }));

/* Parallel calls share one refresh: the refresh token works only once. */
function renew(): Promise<void> {
  const token = storage.get<string>(SESSION);
  if (!token || accountNow() === 'other') return Promise.reject(new SignedOut());
  if (refreshing) return refreshing;
  const mine = turn;
  const job = tokens('refresh_token', { refresh_token: token })
    .then(s => {
      if (mine !== turn) throw new SignedOut();
      store(s);
    })
    .catch((e: unknown) => {
      if (mine !== turn) throw new SignedOut();
      if (e instanceof HttpError && e.status >= 400 && e.status < 500 && e.status !== 429) {
        storage.set(SESSION, null);
        throw new SignedOut();
      }
      throw e;
    })
    .finally(() => {
      if (refreshing === job) refreshing = null;
    });
  return (refreshing = job);
}

async function withToken(send: (token: string) => Promise<Response>): Promise<Response> {
  const mine = turn;
  // Signed out while this was on its way: the answer belongs to nobody here.
  const ours = (r?: Response) => {
    if (mine !== turn) throw new SignedOut();
    return r!;
  };
  if (!access || Date.now() > expires) await renew();
  ours();
  const r = ours(await send(access!));
  if (r.status !== 401) return r;
  await renew();
  ours();
  return ours(await send(access!));
}

async function read<T>(r: Response): Promise<T> {
  const text = await r.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON: the status says enough */
  }
  if (!r.ok) {
    const e = body as {
      error_description?: string;
      msg?: string;
      message?: string;
      error_code?: string;
      code?: string;
    } | null;
    throw new HttpError(r.status, e?.error_description || e?.msg || e?.message, e?.error_code ?? e?.code);
  }
  return body as T;
}

export async function rpc<T = unknown>(name: string, args: object = {}): Promise<T> {
  const body = JSON.stringify(args);
  // A small change still arrives when the page is closed right after it.
  const keepalive = /^travel_(plan|list|diary)_/.test(name) && body.length < 15000;
  const r = await withToken(token =>
    call(`${CONFIG.supabaseUrl}/rest/v1/rpc/${name}`, {
      keepalive,
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body,
    }),
  );
  return read<T>(r);
}

/** A call under /auth/v1 as the signed-in user. */
export async function authApi<T = unknown>(path: string, method = 'GET', body?: object): Promise<T> {
  const r = await withToken(token =>
    call(`${CONFIG.supabaseUrl}/auth/v1${path}`, {
      method,
      headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    }),
  );
  return read<T>(r);
}

/** A call under /auth/v1 without being signed in. Links in the mails come back to this page. */
async function visitor<T = unknown>(path: string, body: object): Promise<T> {
  const r = await call(
    `${CONFIG.supabaseUrl}/auth/v1${path}?redirect_to=${encodeURIComponent(`${location.origin}/`)}`,
    {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  return read<T>(r);
}

/** A shared trip, asked for as nobody, also when someone is signed in here. */
export async function sharedTrip<T>(token: string): Promise<T> {
  const r = await call(`${CONFIG.supabaseUrl}/rest/v1/rpc/travel_shared`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
  });
  return read<T>(r);
}

/** Asks for the password reset mail. */
export const recover = (email: string) => visitor('/recover', { email });

/** True when that signed in at once; otherwise a confirmation mail is on its way. */
export async function signUp(email: string, password: string) {
  const answer = await visitor<Partial<Session> | null>('/signup', { email, password });
  if (answer?.access_token) takeSession(answer as Session);
  return !!answer?.access_token;
}

export const resendConfirmation = (email: string) => visitor('/resend', { type: 'signup', email });

/** Our own server, which only answers signed-in users. With a body it is a POST. */
export async function server<T>(path: string, signal?: AbortSignal, body?: object): Promise<T> {
  const r = await withToken(token =>
    call(`${CONFIG.apiUrl}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal,
    }),
  );
  return read<T>(r);
}

/** The server sleeps when idle: this wakes it before the first search. */
export const wake = () => void fetch(`${CONFIG.apiUrl}/api/health`).catch(() => {});

/** Ends the session at Supabase too. Nobody waits for it. */
export function logout() {
  if (!access) return;
  void fetch(`${CONFIG.supabaseUrl}/auth/v1/logout?scope=local`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${access}` },
    keepalive: true,
  }).catch(() => {});
}

/** `expired`: the session ran out by itself, so other tabs may still hold unsaved work of the same person. */
export function forget(expired = false) {
  turn++;
  access = null;
  refreshing = null;
  storage.set('travel.copy', null);
  storage.set(SESSION, null);
  if (expired) return;
  user = null;
  storage.set(USER, null);
}
