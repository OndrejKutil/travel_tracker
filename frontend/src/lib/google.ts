/* Signing in with Google: the browser goes to Google through Supabase and comes back with the session in the
   address. This tab remembers that it asked, so a link made by someone else cannot sign anybody in. */
import { authApi } from './api';
import { CONFIG } from './config';

const ASKED = 'travel.google';

export function withGoogle() {
  const here = location.pathname + location.search;
  sessionStorage.setItem(ASKED, /^\/(signin|signup|reset)?\/?$/.test(location.pathname) ? '/' : here);
  const back = encodeURIComponent(`${location.origin}/`);
  location.assign(`${CONFIG.supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${back}`);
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
  const back = encodeURIComponent(`${location.origin}/`);
  const { url } = await authApi<{ url: string }>(
    `/user/identities/authorize?provider=google&skip_http_redirect=true&redirect_to=${back}`,
  );
  sessionStorage.setItem(ASKED, '/profile');
  location.assign(url);
}

/** Where to go on after Google, once; null when this tab did not ask. */
export function askedGoogle() {
  const next = sessionStorage.getItem(ASKED);
  sessionStorage.removeItem(ASKED);
  return next;
}
