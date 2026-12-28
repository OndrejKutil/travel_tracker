/* Someone else's trip, opened from its link: fetched without an account, kept up to date while it is looked at,
   and drawn on the map. Nothing here touches the visitor's own trips, and nothing is stored in the browser. */
import { pairs } from 'd3-array';
import { sharedTrip } from './api';
import { gently } from './dom';
import { addDays, daysFrom, km, today, uniq } from './format';
import { map, type Leg, type MapPlace, type PlanPin } from './map';
import type { MapEvents } from '../map/map';
import { exact, placed } from './planner/data';
import { update } from './store';
import { countryName, stopName } from './trips';
import type { Item, Kind, Place, Point, Stay, Stop, Transport } from './types';

/** What public.travel_shared gives to anyone with the link. The Share panel says it in words. */
export interface SharedTrip {
  name: string;
  start: string | null;
  end: string | null;
  stops: Pick<Stop, 'country' | 'city' | 'lat' | 'lon' | 'kind' | 'area' | 'arrived_by' | 'arrived' | 'left'>[];
  items: (Pick<Item, 'position' | 'title' | 'kind' | 'area' | 'lat' | 'lon' | 'at'> & { day: string })[];
  stays: Pick<Stay, 'name' | 'check_in' | 'check_out' | 'place' | 'lat' | 'lon'>[];
  transport: Pick<
    Transport,
    | ('position' | 'way' | 'number' | 'from_name' | 'from_lat' | 'from_lon' | 'to_name' | 'to_lat' | 'to_lon')
    | ('leaves_on' | 'leaves_at' | 'arrives_on' | 'arrives_at')
  >[];
}

export const shared = {
  token: '',
  /** Null once the link was found not to work. */
  trip: undefined as SharedTrip | null | undefined,
  /** The last try did not get an answer. */
  trouble: false,
  /** When the last answer came. */
  at: 0,
};

/* ---------- keeping up to date ---------- */

const EVERY = 60_000;
let turn = 0;
let timer: ReturnType<typeof setTimeout>;

export async function askAgain() {
  const mine = ++turn;
  clearTimeout(timer);
  let trip: SharedTrip | null = null;
  let trouble = false;
  try {
    // Anything else is not one of our links, so there is nothing to ask about.
    if (/^[0-9a-f]{64}$/.test(shared.token)) trip = await sharedTrip<SharedTrip | null>(shared.token);
  } catch {
    trouble = true;
  }
  if (mine !== turn) return;
  if (trouble) {
    if (!shared.trouble) {
      shared.trouble = true;
      update();
    }
  } else take(trip);
  if (!document.hidden && shared.trip !== null) timer = setTimeout(() => void askAgain(), EVERY);
}

function take(trip: SharedTrip | null) {
  const first = !shared.trip;
  const same = !shared.trouble && shared.trip !== undefined && JSON.stringify(shared.trip) === JSON.stringify(trip);
  Object.assign(shared, { trip, trouble: false, at: Date.now() });
  if (same) return;
  holdStill(update);
  // The map keeps the part the visitor is looking at; only the first answer moves it.
  if (trip) drawShared(first);
}

/** Something may be added above what is being read: that stays where it is on the screen. */
function holdStill(change: () => void) {
  const top = (id: string) => document.getElementById(id)?.getBoundingClientRect().top;
  const read =
    scrollY > 0
      ? [...document.querySelectorAll('[data-row]')].find(e => e.getBoundingClientRect().bottom > innerHeight / 4)?.id
      : undefined;
  const before = read && top(read);
  change();
  const after = read && top(read);
  if (typeof before === 'number' && typeof after === 'number' && after !== before)
    scrollBy({ top: after - before, behavior: 'instant' });
}

/** Asks now, about once a minute while the page is looked at, and when someone comes back to it. */
export function follow(token: string) {
  Object.assign(shared, { token, trip: undefined, trouble: false, at: 0 });
  const looked = () => {
    clearTimeout(timer);
    if (!document.hidden) void askAgain();
  };
  document.addEventListener('visibilitychange', looked);
  void askAgain();
  return () => {
    turn++;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', looked);
    Object.assign(shared, { token: '', trip: undefined });
    map.spot(null);
  };
}

/* ---------- the trip as days or as a route ---------- */

export type Entry = { key: string; at: string | null } & (
  | { type: 'item'; x: SharedTrip['items'][number] }
  | { type: 'transport'; x: SharedTrip['transport'][number] }
  | { type: 'bed'; x: SharedTrip['stays'][number] }
);
export interface Day {
  day: string;
  list: Entry[];
}

/** Not over yet, so it is shown as a plan. */
export const ahead = (t: SharedTrip) => {
  const last = t.end || t.start;
  return !!last && last >= today().slice(0, last.length);
};

/** Day by day, in the order its owner gave it. Empty when nothing was planned by day. */
export function daysOf(t: SharedTrip): Day[] {
  if (!t.items.length && !t.stays.length && !t.transport.length) return [];
  const nights = (s: SharedTrip['stays'][number]) => daysFrom(s.check_in, addDays(s.check_out, -1));
  const inTrip = exact(t.start) ? daysFrom(t.start, exact(t.end) ? t.end : t.start) : [];
  const days = uniq([
    ...(ahead(t) ? inTrip : []),
    ...t.items.map(x => x.day),
    ...t.transport.map(x => x.leaves_on),
    ...t.stays.flatMap(nights),
  ]).sort();
  // Rows have no ids here, so they are known by what they say.
  const seen = new Map<string, number>();
  const key = (text: string) => {
    const n = (seen.get(text) ?? 0) + 1;
    seen.set(text, n);
    return `row-${text}${n > 1 ? ` ${n}` : ''}`;
  };
  return days.map(day => ({
    day,
    list: [
      ...[
        ...t.items.filter(x => x.day === day).map(x => ({ type: 'item' as const, x, at: x.at })),
        ...t.transport.filter(x => x.leaves_on === day).map(x => ({ type: 'transport' as const, x, at: x.leaves_at })),
      ].sort((a, b) => (a.x.position ?? 0) - (b.x.position ?? 0) || (a.at || '99').localeCompare(b.at || '99')),
      ...t.stays.filter(s => nights(s).includes(day)).map(x => ({ type: 'bed' as const, x, at: null })),
    ].map((e): Entry => ({ ...e, key: key(`${day} ${titleOf(e)}`) })),
  }));
}
type Bare<E> = E extends Entry ? Omit<E, 'key'> : never;
export const titleOf = (e: Bare<Entry>) =>
  e.type === 'item' ? e.x.title : e.type === 'bed' ? e.x.name : `${e.x.from_name} to ${e.x.to_name}`;
export const stopKey = (i: number) => `row-stop-${i}`;

/** Where a row is on the map: one point, or both ends of a ride. */
export const pointsOf = (e: Entry): Point[] =>
  (e.type === 'transport'
    ? [
        { lat: e.x.from_lat, lon: e.x.from_lon },
        { lat: e.x.to_lat, lon: e.x.to_lon },
      ]
    : [e.x]
  ).filter(placed) as Point[];

/* ---------- the map ---------- */

interface Mark extends Point {
  key: string;
  name: string;
  kind: Kind;
  bed?: boolean;
}
function drawing(t: SharedTrip) {
  const days = daysOf(t);
  const marks: Mark[] = [];
  const legs: Leg[] = [];
  const path = (points: Leg[1][]) => {
    for (const [a, b] of pairs(points)) if (km(a, b) > 0.02) legs.push([a, b]);
  };
  for (const { list } of days) {
    path(
      list.flatMap((e): Leg[1][] =>
        e.type === 'bed'
          ? []
          : pointsOf(e).map((p, i) => ({ ...p, arrived_by: e.type === 'transport' && i ? e.x.way : null })),
      ),
    );
    for (const e of list)
      if (e.type !== 'transport' && placed(e.x) && !marks.some(m => m.bed && m.name === titleOf(e)))
        marks.push({
          ...{ key: e.key, name: titleOf(e), lat: e.x.lat, lon: e.x.lon, bed: e.type === 'bed' },
          kind: e.type === 'item' ? e.x.kind : 'stay',
        });
  }
  const planned = [...marks];
  t.stops.forEach((s, i) => {
    // A town counts as shown once something in it is.
    if (placed(s) && !planned.some(m => km(m, s) < 15))
      marks.push({ key: days.length ? '' : stopKey(i), name: stopName(s), lat: s.lat, lon: s.lon, kind: s.kind });
  });
  if (!days.length) path(t.stops.filter(placed) as Leg[1][]);
  return { marks, legs, countries: uniq(t.stops.map(s => s.country)) };
}
export const onMap = (t: SharedTrip) => {
  const { marks, legs, countries } = drawing(t);
  return marks.length + legs.length + countries.length > 0;
};

export function drawShared(move: boolean) {
  const t = shared.trip;
  if (!t) return;
  const { marks, legs, countries } = drawing(t);
  const plan = ahead(t);
  const pins = marks.map((m): PlanPin => ({ ...m, tone: m.bed ? 'bed' : 'dot', label: '' }));
  const places = marks.map((m): MapPlace => ({ ...m, city: m.name, country: '', visits: 1, state: 'on' }));
  document.body.classList.toggle('wish', plan);
  document.getElementById('legend')!.hidden = true;
  map.show({
    legs,
    places: plan ? [] : places,
    plan: plan ? pins : [],
    colours: c => (countries.includes(c) ? (plan ? 'ideaCalm' : 'calm') : ''),
    home: null,
    regions: null,
  });
  if (!move) return;
  map.spot(null);
  const points: Point[] = marks.length ? marks : legs.flat();
  map.frame({ points, countries: points.length ? [] : countries, most: daysOf(t).length ? 13 : 11 });
}

/** A row was pressed: its place on the map. */
export function showOnMap(points: Point[], country?: string) {
  map.focus({ points, countries: points.length || !country ? [] : [country], most: 14 });
  map.spot(points.length === 1 ? (points[0] as unknown as Place) : null);
  const stage = document.getElementById('stage')!;
  if (stage.getBoundingClientRect().bottom < 260) stage.scrollIntoView({ block: 'start', behavior: gently() });
}

function toRow(key: string) {
  const row = key && document.getElementById(key);
  if (!row) return false;
  document.querySelector('li.here')?.classList.remove('here');
  row.classList.add('here');
  row.scrollIntoView({ block: 'center', behavior: gently() });
  return true;
}
const nameOf = (key: string) => (shared.trip && drawing(shared.trip).marks.find(m => m.key === key)?.name) || '';

/** On this page the map leads only to the rows beside it, never to the visitor's own trips. */
export const sharedEvents: MapEvents = {
  onCountry: () => false,
  onRegion: () => false,
  onPlace: toRow,
  onPlan: key => void toRow(key),
  onSpot: () => {},
  onHome: () => {},
  tipText: { region: () => '', home: () => '', country: c => (c ? countryName(c) : ''), place: nameOf },
};
