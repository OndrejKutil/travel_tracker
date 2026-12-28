/* Signing in with Google: the browser goes to Google through Supabase and comes back with the session in the
   address. This tab remembers that it asked, so a link made by someone else cannot sign anybody in. */
import { authApi } from './api';
import { CONFIG } from './config';
import { native } from './native';
import { toast } from './toast';

const ASKED = 'travel.google';

/* Google refuses to be opened inside an app, so the iPhone app shows it in the phone's own sign-in sheet,
   which returns to an address only the app has. */
const back = encodeURIComponent(native ? 'com.ondrejkutil.travel://auth/callback' : `${location.origin}/`);
async function open(url: string) {
  if (!native) return location.assign(url);
  const answer = await native<string | null>('signIn', url);
  // Closed without an answer: the page stays as it is.
  if (!answer) return void sessionStorage.removeItem(ASKED);
  history.replaceState(null, '', `/#${answer.split('#')[1] ?? answer.split('?')[1] ?? ''}`);
  location.reload();
}

export function withGoogle() {
  const here = location.pathname + location.search;
  sessionStorage.setItem(ASKED, /^\/(signin|signup|reset)?\/?$/.test(location.pathname) ? '/' : here);
  void open(`${CONFIG.supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${back}`).catch((e: Error) =>
    toast(`Could not sign in with Google: ${e.message}`),
  );
}

interface User {
  identities?: { provider: string; identity_data?: { email?: string } }[];
}

/** The Google address connected to this account, '' when there is none. */
export async function googleOf() {
  const { identities } = await authApi<User>('/user');
  const it = identities?.find(i => i.provider === 'google');
  return it ? it.identity_data?.email || 'Connected' : '';
}

/** Adds Google to the account that is signed in, whatever address either has. */
export async function connectGoogle() {
  const { url } = await authApi<{ url: string }>(
    `/user/identities/authorize?provider=google&skip_http_redirect=true&redirect_to=${back}`,
  );
  sessionStorage.setItem(ASKED, '/profile');
  await open(url);
}

/** Where to go on after Google, once; null when this tab did not ask. */
export function askedGoogle() {
  const next = sessionStorage.getItem(ASKED);
  sessionStorage.removeItem(ASKED);
  return next;
}
