/* Loading, signing out, and what is on screen. */
import { closeCard } from './spot';
import { forget, rpc, SignedOut, wake } from './api';
import { drawMap } from './mapView';
import { map } from './map';
import { planner } from './planner/screen';
import { loadPlans } from './planner/data';
import { route } from './router';
import { state } from './state';
import { storage } from './storage';
import { update } from './store';
import { toast } from './toast';
import { yearsOf } from './trips';
import type { Home, PlanRow, Profile, Trip } from './types';

interface Copy {
  at?: number;
  trips: Trip[];
  home: Home | null;
  plans: PlanRow[];
  profile?: Profile;
}
export const savedCopy = () => storage.get<Copy>('travel.copy');
export const keep = (part: Partial<Copy>) => storage.set('travel.copy', { ...savedCopy(), ...part });

function takeCopy(copy: Copy) {
  state.trips = copy.trips;
  state.home = copy.home || null;
  state.profile = copy.profile || state.profile;
  loadPlans(copy.plans);
}

let woken = false;
export async function load(show = true) {
  try {
    const [trips, home, plans, profile] = await Promise.all([
      rpc<Trip[]>('travel_data'),
      rpc<Home | null>('travel_home'),
      rpc<PlanRow[]>('travel_plans'),
      rpc<Profile>('travel_profile'),
    ]);
    Object.assign(state, { trips, home, profile, stale: null });
    loadPlans(plans);
    storage.set('travel.copy', { at: Date.now(), trips, home, plans, profile });
    if (!woken) wake();
    woken = true;
  } catch (e) {
    if (e instanceof SignedOut) return signOut();
    const copy = savedCopy();
    if (!state.trips && copy) takeCopy(copy);
    state.stale = { at: copy?.at, why: (e as Error).message };
  }
  state.dataVersion++;
  if (!state.trips?.some(t => yearsOf(t).includes(state.year))) state.year = '';
  if (show) render();
}

/** Shows the saved copy at once, then asks the database. */
export function resume() {
  const copy = savedCopy();
  if (copy) takeCopy(copy);
  return load();
}

export function signOut() {
  forget();
  loadPlans([]);
  Object.assign(state, { trips: null, home: null, draft: null, profile: { name: '', currency: 'CZK' } });
  history.replaceState(null, '', location.pathname.startsWith('/oauth/') ? location.pathname + location.search : '#');
  render();
}

/** Draws the screen the address asks for. Never over a form with unsaved changes. */
export function render(move = true) {
  if (state.draft?.dirty || planner.dirty()) return;
  state.generation++;
  route();
  planner.enter();
  closeCard(false);
  for (const li of document.querySelectorAll('li.here')) li.classList.remove('here');
  update();
  if (!document.getElementById('stage')?.hidden && document.getElementById('stage')) drawMap(move);
}

export function setFull(on: boolean) {
  document.body.classList.toggle('full', on);
  const button = document.getElementById('expand')!;
  button.textContent = on ? 'Close map' : 'Full screen';
  button.setAttribute('aria-pressed', String(on));
  map.full(on);
  if (!on) closeCard();
}

/** Marks where home is; null takes the marker away. */
export async function setHome(next: Home | null) {
  const old = state.home;
  try {
    await rpc('travel_set_home', { p: next });
  } catch (x) {
    return toast(`Home not saved: ${(x as Error).message}`);
  }
  state.home = next;
  keep({ home: next });
  closeCard();
  drawMap(false);
  render();
  toast(next ? `Home is ${next.name}` : 'Home marker removed', () => void setHome(old));
}

export function findHome() {
  setFull(true);
  drawMap(true);
  document.getElementById('find')!.focus();
  toast('Find your town or select a spot, then choose “This is my home”');
}

export async function loadCountries() {
  try {
    state.countries = (await (await fetch('/country-names.json')).json()) as Record<string, string>;
  } catch {
    /* the codes will do */
  }
}
