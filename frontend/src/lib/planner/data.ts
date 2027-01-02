/* The plans of the trips: days, stays and transport, and the changes to them. */
import { keep, load } from '../app';
import { HttpError } from '../api';
import { addDays, brief, daysFrom, km, nice, range, today } from '../format';
import { elevationOf } from '../spot';
import { state } from '../state';
import { update } from '../store';
import { toast } from '../toast';
import type { Item, MaybePoint, Place, Plan, PlanRow, Point, Stay, Stop, Transport, Trip } from '../types';
import { onTheWay, queue as inLine } from './line';
import { settledArgs } from './outbox';
import { refresh, ui } from './screen';
import { running, thisDay } from './today';

export type Entry =
  | { key: string; type: 'item'; x: Item; at: string | null }
  | { key: string; type: 'transport'; x: Transport; at: string | null };
export type PlanType = 'item' | 'stay' | 'transport';

let plans = new Map<number, Plan>();
export const planOf = (t: Trip) => {
  if (!plans.has(t.id)) plans.set(t.id, { items: [], stays: [], transport: [] });
  return plans.get(t.id)!;
};
export const loadPlans = (list?: PlanRow[] | null) => {
  plans = new Map((list || []).map(({ trip, ...p }) => [trip, p]));
  // What was typed and is not saved yet stays on the page.
  for (const [id, { t, p }] of typed) Object.assign(planOf(t).items.find(x => x.id === id) ?? {}, p);
};
/** The account left this page. */
export const forgetPlans = () => {
  failed = false;
  typed.clear();
  clearTimeout(timer);
  plans = new Map();
};
const rows = (t: Trip, type: PlanType) =>
  planOf(t)[type === 'item' ? 'items' : type === 'stay' ? 'stays' : 'transport'] as { id: number }[];
/** The one held now: fetching again replaces them all, so an older one may still be in a form or an Undo. */
const now = <T extends { id: number }>(t: Trip, type: PlanType, x: T): T =>
  (rows(t, type).find(y => y.id === x.id) as T | undefined) ?? x;

export const exact = (d?: string | null): d is string => d?.length === 10;
export const placed = <T extends MaybePoint>(p: T | null | undefined): p is T & Point => p?.lat != null;

export const daysOf = (t: Trip) =>
  exact(t.start) ? daysFrom(t.start, exact(t.end) ? t.end : t.start).slice(0, 90) : [];
export const entries = (t: Trip, day: string | null): Entry[] =>
  [
    ...planOf(t)
      .items.filter(x => x.day === day)
      .map((x): Entry => ({ key: `item:${x.id}`, type: 'item', x, at: x.at })),
    ...(day
      ? planOf(t)
          .transport.filter(x => x.leaves_on === day)
          .map((x): Entry => ({ key: `transport:${x.id}`, type: 'transport', x, at: x.leaves_at }))
      : []),
  ].sort((a, b) => a.x.position - b.x.position || (a.at || '99').localeCompare(b.at || '99') || a.x.id - b.x.id);

const covers = (s: Stay, night: string) => s.check_in <= night && night < s.check_out;
export const beds = (t: Trip, night: string) => planOf(t).stays.filter(s => s.status !== 'option' && covers(s, night));
export const options = (t: Trip, night: string) => planOf(t).stays.some(s => s.status === 'option' && covers(s, night));
export const riding = (t: Trip, night: string) =>
  planOf(t).transport.find(x => x.arrives_on! > x.leaves_on && x.leaves_on <= night && night < x.arrives_on!);
/** The day it arrives in words, when that is another one: ' the next day' or ' on Tue 21'. */
export const arrivalDay = (x: Pick<Transport, 'leaves_on' | 'arrives_on'>) =>
  !x.arrives_on || x.arrives_on === x.leaves_on
    ? ''
    : x.arrives_on === addDays(x.leaves_on, 1)
      ? ' the next day'
      : ` on ${brief(x.arrives_on)}`;
export const arrival = (x: Pick<Transport, 'leaves_on' | 'arrives_on' | 'arrives_at'>) =>
  x.arrives_at || arrivalDay(x) ? `arrives${x.arrives_at ? ` ${x.arrives_at}` : ''}${arrivalDay(x)}` : '';
export const nights = (t: Trip) => daysOf(t).slice(0, -1);
export const missing = (t: Trip) => nights(t).filter(n => !beds(t, n).length && !riding(t, n));
/** Whether to point out nights without a bed: only once one place to sleep was added. */
export const nags = (t: Trip) => planOf(t).stays.some(s => s.status !== 'option');
export const outside = (t: Trip) => {
  const days = new Set(daysOf(t));
  return planOf(t).items.filter(x => x.day && !days.has(x.day));
};
/* Places of the trip that are not in the plan yet are offered too. A town counts as planned once something is near it. */
export function offered(t: Trip) {
  const p = planOf(t);
  const near = (s: Stop) =>
    [...p.items, ...p.stays.filter(x => x.status !== 'option')].some(x => placed(x) && km(x, s) < 15);
  return t.stops.filter(s => s.city && !p.items.some(x => x.title === s.city) && !(s.kind === 'city' && near(s)));
}
export const spots = (t: Trip): Point[] =>
  [...t.stops, ...planOf(t).stays.filter(s => s.status !== 'option'), ...planOf(t).items].filter(placed) as Point[];
export const nearTrip = (t: Trip) => {
  const all = spots(t);
  return (p: MaybePoint) => placed(p) && (!all.length || all.some(s => km(s, p) < 300));
};
/** Where the day is spent, for the search and the usual weather. */
export const around = (t: Trip, day: string | null | undefined): MaybePoint | null =>
  (day &&
    [...entries(t, day)]
      .reverse()
      .map(e => (e.type === 'item' ? e.x : { lat: e.x.to_lat, lon: e.x.to_lon }))
      .find(placed)) ||
  (day && beds(t, day).find(placed)) ||
  spots(t)[0] ||
  state.home;
export const hasPlan = (t: Trip) => {
  const p = plans.get(t.id);
  return !!p && p.items.length + p.stays.length + p.transport.length > 0;
};
/** A trip shows its planner while it is still to come or going on. A single day only when it was planned here. */
export const usesPlanner = (t: Trip | undefined | null): boolean =>
  !!t &&
  !t.idea &&
  ((!!state.view.sub && (state.view.sub !== 'today' || running(t))) ||
    t.start! > today().slice(0, t.start?.length) ||
    (exact(t.end) && t.end > thisDay()) ||
    (running(t) && (t.end! > t.start! || hasPlan(t))));

/* ---------- saving ---------- */
function queue<T>(name: string, args: object): Promise<T> {
  const copy = () => ({ plans: [...plans].map(([trip, p]) => ({ trip, ...p })) });
  return inLine(name, args, copy).then(r => {
    // What was just added is put in its place after this.
    setTimeout(() => keep(settledArgs(copy())));
    return r as T;
  });
}
/** Every row this page knows, to tell what someone else added. */
export const knownRows = () => {
  const all = [...plans.values()];
  const ids = (list: { id: number }[]) => new Set(list.map(x => x.id));
  return {
    item: ids(all.flatMap(p => p.items)),
    stay: ids(all.flatMap(p => p.stays)),
    transport: ids(all.flatMap(p => p.transport)),
  };
};
/** When it fails, the page goes back to what the database has. */
export function send<T = unknown>(name: string, args: object): Promise<T> {
  return queue<T>(name, args).catch((e: Error) => {
    toast(`Not saved: ${e.message}`);
    setTimeout(() => void load());
    throw e;
  });
}
export const quietly = (p: Promise<unknown>) => p.catch(() => {});

export function arrange(t: Trip, day: string | null, keys: string[]) {
  keys.forEach((k, i) => {
    const [type, id] = k.split(':');
    const x = rows(t, type as PlanType).find(y => y.id === +id) as Item | Transport | undefined;
    if (!x) return;
    x.position = i + 1;
    if (type === 'item') (x as Item).day = day;
  });
  return quietly(send('travel_plan_arrange', { p_trip: t.id, p_day: day, p_keys: keys }));
}
export const byTime = (list: Entry[], at: string | null) => {
  const i = at ? list.findIndex(e => e.at && e.at > at) : -1;
  return i < 0 ? list.length : i;
};

export function move(t: Trip, key: string, day: string | null, index: number | null, say = true) {
  const [type, id] = key.split(':');
  const x = rows(t, type as PlanType).find(y => y.id === +id) as Item | Transport | undefined;
  if (!x) return;
  const from = type === 'item' ? (x as Item).day : (x as Transport).leaves_on;
  const old = entries(t, from).map(e => e.key);
  if (type === 'transport' && day !== from) {
    toast('Transport keeps the day on its ticket. Open it to change the day.');
    return refresh();
  }
  const rest = entries(t, day).filter(e => e.key !== key);
  const keys = rest.map(e => e.key);
  keys.splice(index ?? byTime(rest, type === 'item' ? (x as Item).at : (x as Transport).leaves_at), 0, key);
  void arrange(t, day, keys);
  refresh();
  if (from !== day && say) {
    const { title } = x as Item;
    toast(day ? `Moved ${title} to ${nice(day)}` : `${title} is in “Not planned yet”`, () => {
      void arrange(t, from, old);
      refresh();
    });
  }
}

export async function addItem(t: Trip, day: string | null, p: Place | Stop, say?: boolean) {
  const name = p.city || ('country_name' in p ? p.country_name : '') || '';
  const x = {
    title: name.slice(0, 200),
    day,
    kind: (p.city && p.kind !== 'home' && p.kind) || 'other',
    country: p.country || null,
    area: p.area || '',
    lat: p.lat ?? null,
    lon: p.lon ?? null,
    elevation: p.elevation ?? null,
    notes: p.notes || '',
    physical: p.kind === 'peak',
  } as const;
  const id = await send<number>('travel_plan_save', { p_trip: t.id, p_type: 'item', p: x }).catch(() => null);
  if (!id) return null;
  planOf(t).items.push({ position: 1e5, at: null, with_people: false, ...x, id });
  void arrange(
    t,
    day,
    entries(t, day).map(e => e.key),
  );
  refresh(true);
  if (say) toast(day ? `Added ${x.title} to ${nice(day)}` : `Kept ${x.title} for later`);
  if (p.kind === 'peak' && x.elevation == null && p.osm)
    try {
      const elevation = await elevationOf(p.osm);
      if (elevation != null) {
        const item = planOf(t).items.find(y => y.id === id);
        if (item) {
          item.elevation = elevation;
          void quietly(send('travel_plan_save', { p_trip: t.id, p_type: 'item', p: { id, elevation } }));
          if (!ui.open) refresh();
        }
      }
    } catch {
      /* fine without it */
    }
  return id;
}

/** What to focus once this one is gone from its day: the next one, or the button to add. */
export function focusAfter(t: Trip, key: string) {
  const x = planOf(t).items.find(y => `item:${y.id}` === key);
  if (!x) return;
  const keys = entries(t, x.day).map(e => e.key);
  const i = keys.indexOf(key);
  const next = keys[i + 1] ?? keys[i - 1];
  ui.focus = x.day ? (next ? `head-${next}` : 'add-day') : next ? `chip-${next}` : 'add-tray';
}

export function remove(t: Trip, type: PlanType, x: { id: number }, name: string) {
  flush();
  const list = rows(t, type);
  const i = list.findIndex(y => y.id === x.id);
  if (i < 0) return;
  if (type === 'item') focusAfter(t, `item:${x.id}`);
  const mark = (gone: boolean) =>
    void quietly(send('travel_plan_set_deleted', { p_type: type, p_id: x.id, p_deleted: gone }));
  list.splice(i, 1);
  ui.open = null;
  mark(true);
  refresh();
  toast(`Removed ${name}`, () => {
    if (now(t, type, x) === x && !rows(t, type).includes(x)) rows(t, type).splice(i, 0, x);
    mark(false);
    refresh();
  });
}

/* Typing saves a moment after it stops, or at once when the page is left. */
interface Typed {
  t: Trip;
  p: Partial<Item>;
}
const typed = new Map<number, Typed>();
let timer: ReturnType<typeof setTimeout>;
let failed = false;
export function patch(t: Trip, x: Item, change: Partial<Item>) {
  Object.assign(x, change);
  Object.assign(now(t, 'item', x), change);
  typed.set(x.id, { t, p: { ...typed.get(x.id)?.p, ...change } });
  clearTimeout(timer);
  timer = setTimeout(flush, 700);
  update();
}
export function flush() {
  clearTimeout(timer);
  const all = [...typed];
  typed.clear();
  for (const [id, { t, p }] of all)
    queue('travel_plan_save', {
      p_trip: t.id,
      p_type: 'item',
      p: { ...p, title: p.title?.trim() || undefined, id },
    }).then(
      () => {
        failed = false;
      },
      (e: Error) => {
        // Removed somewhere else meanwhile: there is nothing to save it to.
        if (e instanceof HttpError && e.code === 'P0002') {
          toast(`Not saved: ${e.message}`);
          return void load();
        }
        failed = true;
        typed.set(id, { t, p: { ...p, ...typed.get(id)?.p } });
        toast(`Not saved: ${e.message}`, flush, 'Try again');
      },
    );
}
export const saving = () => onTheWay() > 0 || typed.size > 0;
/** Closing the page now would lose something: the one change on its way still arrives. */
export const wouldLose = () => onTheWay() > 1 || failed;

export function setStatus(
  t: Trip,
  type: 'stay' | 'transport',
  x: Stay | Transport,
  status: Stay['status'] | Transport['status'],
) {
  x.status = status;
  now(t, type, x).status = status;
  void quietly(send('travel_plan_save', { p_trip: t.id, p_type: type, p: { id: x.id, status } }));
}

export function choose(t: Trip, s: Stay) {
  const swap = planOf(t).stays.filter(
    x => x !== s && x.status === 'chosen' && x.check_in < s.check_out && s.check_in < x.check_out,
  );
  const set = (mine: Stay['status'], others: Stay['status']) => {
    setStatus(t, 'stay', s, mine);
    for (const x of swap) setStatus(t, 'stay', x, others);
    refresh(true);
  };
  set('chosen', 'option');
  toast(`Chose ${s.name}`, () => set('option', 'chosen'));
}

/** The letters of the places being compared, as on the map. */
export const letters = (t: Trip) =>
  new Map(
    planOf(t)
      .stays.filter(s => s.status === 'option')
      .sort((a, b) => a.check_in.localeCompare(b.check_in) || a.check_out.localeCompare(b.check_out) || a.id - b.id)
      .map((s, i) => [s, String.fromCharCode(65 + (i % 26))]),
  );

export const stayNights = (a: string, b: string) => (daysFrom(a, b).length === 2 ? nice(a) : range(a, b, true));

export async function shift(t: Trip, n: number) {
  for (const x of planOf(t).items) if (x.day) x.day = addDays(x.day, n);
  await send('travel_plan_shift', { p_trip: t.id, p_days: n });
}
export const isPlanned = (t: Trip) => planOf(t).items.some(x => x.day);
/** Placed things from the plan that are not among the trip's places yet, for after the trip. */
export const visitedFromPlan = (t: Trip): Stop[] =>
  !plans.has(t.id)
    ? []
    : daysOf(t)
        .flatMap(d => entries(t, d))
        .flatMap(e =>
          e.type === 'item' && placed(e.x) && e.x.country && !t.stops.some(s => s.city === e.x.title) ? [e.x] : [],
        )
        .map(x => ({
          country: x.country!,
          city: x.title,
          lat: x.lat,
          lon: x.lon,
          kind: x.kind,
          area: x.area,
          elevation: x.elevation,
          arrived: x.day,
          left: null,
          notes: x.notes,
          arrived_by: null,
          favourite: false,
        }));
