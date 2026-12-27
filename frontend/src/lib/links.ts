/* The addresses a mail from Supabase comes back with. */
import { forget, takeSession } from './api';
import { state } from './state';
import { toast } from './toast';

/** Takes what the fragment carries and cleans the address at once. */
export function takeLink() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const access = fragment.get('access_token');
  const refresh = fragment.get('refresh_token');
  const type = fragment.get('type');
  const recovery = type === 'recovery';
  const signsIn = (recovery || type === 'signup') && !!access && !!refresh;
  const failed = fragment.has('error_description');
  if (!signsIn && !failed) return false;
  history.replaceState(null, '', location.pathname + location.search);
  if (signsIn) {
    forget();
    takeSession({
      access_token: access,
      refresh_token: refresh,
      expires_in: Number(fragment.get('expires_in')) || undefined,
    });
    Object.assign(state, { trips: null, draft: null, recovery, linkExpired: false });
    if (!recovery) toast('Your email is confirmed');
  } else {
    state.linkExpired = true;
    if (state.trips) toast('That link has expired.');
  }
  return true;
}
