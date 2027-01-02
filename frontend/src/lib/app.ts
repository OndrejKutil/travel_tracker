/* Loading, signing out, and what is on screen. */
import { here } from './address';
import { closeCard } from './spot';
import { accountNow, forget, logout, Offline, rpc, SignedOut, signedIn, signInTurn, wake } from './api';
import { drawMap } from './mapView';
import { loadWorld, map } from './map';
import { planner } from './planner/screen';
import { forgetPlans, knownRows, loadPlans } from './planner/data';
import { diaryUnsaved, forgetDiary, loadDiary, sentLater } from './planner/diary';
import { sends, settled } from './planner/line';
import { forgetLists, knownItems, loadLists } from './planner/lists';
import { forgetOutbox, pending, sendAll, waits, type Sent } from './planner/outbox';
import { nav, route } from './router';
import { state } from './state';
import { storage } from './storage';
import { update } from './store';
import { toast } from './toast';
import { forgetForms } from './unfinished';
import { plural } from './format';
import { yearsOf } from './trips';
import { calendarTurn } from './best';
import type { Calendar, DiaryDay, Home, ListItem, PlanRow, Profile, Trip } from './types';

interface Copy {
  at?: number;
  trips: Trip[];
  home: Home | null;
  plans: PlanRow[];
  lists?: ListItem[];
  diary?: DiaryDay[];
  profile?: Profile;
  calendar?: Calendar;
}
export const savedCopy = () => storage.get<Copy>('travel.copy');
export const keep = (part: Partial<Copy>) => storage.set('travel.copy', { ...savedCopy(), ...part });

function takeCopy(copy: Copy) {
  state.trips = copy.trips;
  state.home = copy.home || null;
  state.profile = copy.profile || state.profile;
  state.calendar = copy.calendar || state.calendar;
  loadPlans(copy.plans);
  loadLists(copy.lists);
  loadDiary(copy.diary);
}

/** A change could not be sent and waits: the page says so. */
export function wentOffline() {
  retryLater();
  if (state.stale?.offline) return;
  state.stale = { at: savedCopy()?.at, why: 'you are offline', offline: true };
  setTimeout(update);
}
/* The browser does not always notice that the connection is back. */
let retry: ReturnType<typeof setTimeout> | undefined;
function retryLater() {
  clearTimeout(retry);
  retry = setTimeout(() => {
    if (!state.trips || (!state.stale?.offline && !waits())) return;
    if (document.hidden || !navigator.onLine) return retryLater();
    void load(true, true);
  }, 20000);
}
/** Sends what waited. The page keeps showing its own copy until all of it is there. */
async function sendWaiting(): Promise<Sent | null> {
  if (!waits()) return null;
  if (!state.trips) {
    const copy = savedCopy();
    if (copy) takeCopy(copy);
  }
  return sendAll(() => ({ ...knownRows(), list: knownItems() }));
}
function tell(sent: Sent) {
  if (sent.refused.length) toast(`${plural(sent.refused.length, 'change')} could not be saved: ${sent.refused[0]}`);
  else if (sent.saved) toast(`${plural(sent.saved, 'change')} saved`);
  for (const d of sent.diary) sentLater(d.trip, d.day, d.before);
}

const popoverOpen = () => !!document.querySelector(':popover-open');
/** A form filled in again after the page closed, and not touched yet: it is made anew with what the database has. */
const justRestored = () =>
  state.draft?.kept && !state.draft.dirty && !document.activeElement?.matches('form input, form textarea');
/** Whether drawing anew would get in the way of what someone is doing. */
const inUse = () => (!!state.draft && !justRestored()) || !!state.spot || planner.busy() || popoverOpen();

/** Draws again with data that came late, unless that would get in the way. */
export function renderIfIdle() {
  if (state.trips && !inUse()) render('gently');
}

let woken = false;
let latest = 0;
let running = 0;
let missed = false;

/** Something new was left out because the page was in use. */
export const catchUp = () => {
  if (missed && state.trips && !inUse()) void load(true, true);
};

/** Fetches everything. `polite` leaves the page alone if someone started doing something meanwhile. */
export async function load(show = true, polite = false, again = 0): Promise<void> {
  const mine = ++latest;
  const who = signInTurn();
  const first = !state.trips;
  let sent = sends();
  const old = () => mine !== latest || who !== signInTurn();
  running++;
  try {
    const waited = await sendWaiting();
    if (waited) tell(waited);
    if (old()) return;
    sent = sends();
    const turn = calendarTurn();
    const [trips, home, plans, lists, diary, profile, fresh] = await Promise.all([
      rpc<Trip[]>('travel_data'),
      rpc<Home | null>('travel_home'),
      rpc<PlanRow[]>('travel_plans'),
      rpc<ListItem[]>('travel_lists'),
      rpc<DiaryDay[]>('travel_diary'),
      rpc<Profile>('travel_profile'),
      rpc<Calendar>('travel_calendar'),
    ]);
    if (old()) return;
    // Something was saved while this was on its way: it may not be in the answer.
    if (sends() !== sent && again < 3) {
      await settled();
      return old() ? undefined : await load(show, polite, again + 1);
    }
    missed = polite && !!state.trips && inUse();
    if (missed) {
      // The answer has to wait, but the connection is back.
      if (state.stale) {
        state.stale = null;
        update();
      }
      return;
    }
    // Changed while this was on its way: what is here is newer.
    const calendar = turn === calendarTurn() ? fresh : state.calendar;
    Object.assign(state, { trips, home, profile, calendar, stale: null });
    loadPlans(plans);
    loadLists(lists);
    loadDiary(diary);
    storage.set('travel.copy', { at: Date.now(), trips, home, plans, lists, diary, profile, calendar });
    if (!woken) wake();
    woken = true;
  } catch (e) {
    if (old()) return;
    if (e instanceof SignedOut) return signOut(true);
    const copy = savedCopy();
    if (!state.trips && copy) takeCopy(copy);
    state.stale = { at: copy?.at, why: (e as Error).message, offline: e instanceof Offline };
    if (state.stale.offline || waits()) retryLater();
    if (polite && state.trips && inUse()) {
      missed = true;
      return;
    }
  } finally {
    running--;
  }
  void loadWorld();
  state.dataVersion++;
  if (!state.trips?.some(t => yearsOf(t).includes(state.year))) state.year = '';
  if (show) render(first || 'gently');
}

/** Shows the saved copy at once, then asks the database. */
export function resume() {
  const copy = savedCopy();
  if (copy) takeCopy(copy);
  void loadWorld();
  return load(true, true);
}

/** Takes everything of the account off the page. When the session ran out, the address stays for after signing in. */
export function signOut(expired = false) {
  if (document.body.classList.contains('full')) setFull(false);
  forget(expired);
  forgetPlans();
  forgetLists();
  forgetDiary(expired);
  forgetOutbox(expired);
  forgetForms(expired);
  planner.forget();
  Object.assign(state, {
    ...{ trips: null, home: null, draft: null, form: null, waiting: null, stale: null, expired },
    profile: { name: '', currency: 'CZK' },
    calendar: { country: null, holidays: [], dates: [] },
  });
  // Whoever reads a shared trip stays there when another tab signs out.
  if (!expired && state.view.name !== 'shared') {
    history.replaceState(null, '', '/');
    nav.here = here();
  }
  render();
}

/** "Sign out": what was typed last is saved first. */
export async function leave(sure = false) {
  planner.flush();
  await Promise.race([settled(), new Promise(done => setTimeout(done, 3000))]);
  const n = pending();
  if (n && !sure)
    return toast(
      `${plural(n, 'change')} not sent yet. Signing out would lose ${n > 1 ? 'them' : 'it'}.`,
      () => void leave(true),
      'Sign out anyway',
    );
  if (diaryUnsaved() && !sure)
    return toast(
      'Your diary is not saved yet, and signing out would lose it.',
      () => void leave(true),
      'Sign out anyway',
    );
  logout();
  signOut();
}

/** Another tab signed in or out. */
export function followOtherTabs() {
  const account = accountNow();
  if (account === 'none') {
    if (state.trips || state.expired) signOut();
  } else if (account === 'other') location.reload();
  else if (!signedIn()) {
    if (state.trips && !state.draft?.dirty && !planner.dirty()) signOut(true);
  } else if (!state.trips && !state.recovery && !running) {
    state.expired = false;
    render();
    void load();
  }
}

/** Draws the screen the address asks for. Never over a form with unsaved changes. */
export function render(move: boolean | 'gently' = true) {
  if (state.draft?.dirty || planner.dirty()) return;
  state.generation++;
  route();
  planner.enter();
  closeCard(false);
  for (const li of document.querySelectorAll('li.here')) li.classList.remove('here');
  update();
  if (!document.getElementById('stage')?.hidden && document.getElementById('stage'))
    drawMap(state.view.name !== 'shared' && move);
}

export function setFull(on: boolean) {
  // The browser's Back closes the full map; see leaveFull.
  if (on && !history.state?.full) history.pushState({ full: true }, '');
  document.body.classList.toggle('full', on);
  const button = document.getElementById('expand')!;
  button.lastElementChild!.textContent = button.title = on ? 'Close the map' : 'Full screen';
  for (const id of ['head', 'top', 'body']) document.getElementById(id)?.toggleAttribute('inert', on);
  map.full(on);
  if (!on) closeCard();
}

/** Closes the full map and takes its step out of the history. */
export function leaveFull() {
  setFull(false);
  if (!history.state?.full) return;
  leaving = true;
  history.back();
}
let leaving = false;
/** Whether the address event is only that step going away. */
export function onlyLeft() {
  const it = leaving;
  leaving = false;
  return it;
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
  render('gently');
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
