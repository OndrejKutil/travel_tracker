/* The countries a visitor pressed on the landing page. They wait here until there is an account to keep them in. */
import { rpc } from './api';
import { load } from './app';
import { plural } from './format';
import { state } from './state';
import { storage } from './storage';
import { toast } from './toast';
import { newStop, stored } from './trips';

const KEY = 'travel.picked';
export const picked = () => {
  const list = storage.get<unknown>(KEY);
  return Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string' && /^[A-Z]{2}$/.test(c)) : [];
};
export const setPicked = (list: string[]) => storage.set(KEY, list.length ? list : null);

/** Into a new account they go as one trip, which can be split up later. An account with trips stays as it is. */
export async function keepPicked() {
  const list = picked();
  if (!list.length || !state.trips || state.stale) return;
  if (state.trips.length) return setPicked([]);
  setPicked([]); // first, so that it cannot happen twice
  const stops = list.map(country => stored(newStop({ city: null, country, lat: null, lon: null })));
  try {
    await rpc('travel_save_trip', { p_id: null, p: { name: "Countries I've been to", idea: false, stops } });
  } catch (x) {
    setPicked(list);
    return toast(`Your countries were not kept: ${(x as Error).message}`, () => void keepPicked(), 'Try again');
  }
  await load();
  toast(`Kept ${plural(list.length, 'country', 'countries')}. Add the trips when you remember them.`);
}
