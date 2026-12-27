/* Supabase (sign-in and the travel_* functions) and our own server (search, weather). */
import { CONFIG } from './config';
import { storage } from './storage';

export class SignedOut extends Error {}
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
let access: string | null = null;
let expires = Infinity;
let refreshing: Promise<void> | null = null;

export const signedIn = () => !!storage.get<string>(SESSION);

export function takeSession(s: Session) {
  access = s.access_token;
  expires = s.expires_in ? Date.now() + (s.expires_in - 30) * 1000 : Infinity;
  storage.set(SESSION, s.refresh_token);
}

export async function auth(grant: 'password' | 'refresh_token', body: object) {
  const r = await fetch(`${CONFIG.supabaseUrl}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  takeSession(await read<Session>(r));
}

/* Parallel calls share one refresh: the refresh token works only once. */
function renew(): Promise<void> {
  const token = storage.get<string>(SESSION);
  if (!token) return Promise.reject(new SignedOut());
  return (refreshing ??= auth('refresh_token', { refresh_token: token })
    .catch((e: unknown) => {
      if (e instanceof HttpError && e.status >= 400 && e.status < 500 && e.status !== 429) {
        storage.set(SESSION, null);
        throw new SignedOut();
      }
      throw e;
    })
    .finally(() => {
      refreshing = null;
    }));
}

async function withToken(send: (token: string) => Promise<Response>): Promise<Response> {
  if (!access || Date.now() > expires) await renew();
  const r = await send(access!);
  if (r.status !== 401) return r;
  await renew();
  return send(access!);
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
    const e = body as { error_description?: string; msg?: string; message?: string; error_code?: string } | null;
    throw new HttpError(r.status, e?.error_description || e?.msg || e?.message, e?.error_code);
  }
  return body as T;
}

export async function rpc<T = unknown>(name: string, args: object = {}): Promise<T> {
  const r = await withToken(token =>
    fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    }),
  );
  return read<T>(r);
}

/** A call under /auth/v1 as the signed-in user. */
export async function authApi<T = unknown>(path: string, method = 'GET', body?: object): Promise<T> {
  const r = await withToken(token =>
    fetch(`${CONFIG.supabaseUrl}/auth/v1${path}`, {
      method,
      headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    }),
  );
  return read<T>(r);
}

/** A call under /auth/v1 without being signed in. Links in the mails come back to this page. */
async function visitor<T = unknown>(path: string, body: object): Promise<T> {
  const r = await fetch(
    `${CONFIG.supabaseUrl}/auth/v1${path}?redirect_to=${encodeURIComponent(`${location.origin}/`)}`,
    {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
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
    fetch(`${CONFIG.apiUrl}${path}`, {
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

export function forget() {
  storage.set(SESSION, null);
  storage.set('travel.copy', null);
  access = null;
}
