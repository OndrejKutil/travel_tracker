import { load } from './app';
import { nav } from './router';
import { state } from './state';

/** After signing in: off the sign-in address, then the trips. */
export function enter() {
  state.email = '';
  if (['#signin', '#signup', '#reset'].includes(location.hash)) {
    history.replaceState(null, '', '#');
    nav.here = '#';
  }
  return load();
}
