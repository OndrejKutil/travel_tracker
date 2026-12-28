/* Signing in with Google: the browser goes to Google through Supabase and comes back with the session in the
   address. This tab remembers that it asked, so a link made by someone else cannot sign anybody in. */
import { CONFIG } from './config';

const ASKED = 'travel.google';

export function withGoogle() {
  const here = location.pathname + location.search;
  sessionStorage.setItem(ASKED, /^\/(signin|signup|reset)?\/?$/.test(location.pathname) ? '/' : here);
  const back = encodeURIComponent(`${location.origin}/`);
  location.assign(`${CONFIG.supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${back}`);
}

/** Where to go on after Google, once; null when this tab did not ask. */
export function askedGoogle() {
  const next = sessionStorage.getItem(ASKED);
  sessionStorage.removeItem(ASKED);
  return next;
}
