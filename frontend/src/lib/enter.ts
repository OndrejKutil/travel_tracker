import { load } from './app';
import { keepPicked } from './picked';
import { nav } from './router';
import { state } from './state';

/** After signing in: off the sign-in address, then the trips. */
export async function enter() {
  state.email = '';
  state.expired = false;
  if (['#signin', '#signup', '#reset'].includes(location.hash)) {
    history.replaceState(null, '', '#');
    nav.here = '#';
  }
  await load();
  await keepPicked();
}
