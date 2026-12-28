/* The addresses a mail from Supabase, or signing in with Google, comes back with. */
import { forget, signedIn, takeSession } from './api';
import { askedGoogle } from './google';
import { state } from './state';
import { toast } from './toast';

/** Takes what the fragment carries and cleans the address at once. */
export function takeLink() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const access = fragment.get('access_token');
  const refresh = fragment.get('refresh_token');
  const type = fragment.get('type');
  const recovery = type === 'recovery';
  const failed = fragment.has('error_description');
  const google = (access && !type) || failed ? askedGoogle() : null;
  const signsIn = (recovery || type === 'signup' || google != null) && !!access && !!refresh;
  if (!signsIn && !failed) return false;
  const consent = google?.startsWith('/oauth/');
  if (google != null) history.replaceState(null, '', signsIn || consent || signedIn() ? google : '/signin');
  else history.replaceState(null, '', location.pathname + location.search);
  if (signsIn) {
    forget();
    takeSession({
      access_token: access,
      refresh_token: refresh,
      expires_in: Number(fragment.get('expires_in')) || undefined,
    });
    Object.assign(state, { trips: null, draft: null, recovery, linkExpired: false });
    if (type === 'signup') toast('Your email is confirmed');
    if (google === '/profile') toast('Google is connected');
  } else if (google != null) {
    toast(
      fragment.get('error_code') === 'identity_already_exists'
        ? 'That Google account already belongs to another account here.'
        : google === '/profile'
          ? 'Google was not connected. Try again.'
          : 'Signing in with Google did not finish. Try again.',
    );
  } else {
    state.linkExpired = true;
    if (state.trips) toast('That link has expired.');
  }
  // The page that lets an app in is another one, see main.tsx.
  if (consent) location.reload();
  return true;
}
