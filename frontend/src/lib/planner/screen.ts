/* Which planner screen is shown, what is open on it, and how it talks to the map. */
import { go, here } from '../address';
import { pairs } from 'd3-array';
import { render } from '../app';
import { dragBetween } from '../dnd';
import { gently } from '../dom';
import { addDays, dow, km, money, uniq } from '../format';
import type { Leg, PlanPin, Target } from '../map';
import { left, nav } from '../router';
import { state } from '../state';
import type { MaybePoint, Place, Stay, Transport, Trip } from '../types';
import * as data from './data';
import { diaryUnsaved, flushDiary } from './diary';
import { newForm, putSpot, type PlanForm } from './forms';
import { dropRow, flushLists, listsUnsaved } from './lists';
import { running, thisDay } from './today';

const SUBS = ['today', 'day', 'all', 'bookings', 'lists', 'diary', 'stay', 'transport'] as const;
export type Sub = (typeof SUBS)[number];
export interface Where {
  t: Trip;
  sub: Sub;
  day: string | null;
}

export const ui = {
  /** The row that shows its details, as a key like 'item:4'. */
  open: null as string | null,
  adding: null as 'day' | 'tray' | null,
  removing: false,
  form: null as PlanForm | null,
  shown: null as Where | null,
  /** What to focus after drawing again (data-focus). */
  focus: null as string | null,
};
const lastDay: Record<number, string> = {};
let jumping = false;
/** Go somewhere with a row or the add field already open. */
export const jump = (to: string) => {
  jumping = true;
  go(to);
};
export const href = (t: Trip, ...rest: (string | number)[]) => `/trip/${[t.id, ...rest].join('/')}`;
export const wide = () => matchMedia('(min-width: 1000px)').matches;

export function where(t: Trip): Where {
  const days = data.daysOf(t);
  const { sub: asked, arg = '' } = state.view;
  const usual: Sub = running(t) && asked !== 'days' ? 'today' : wide() && days.length > 1 ? 'all' : 'day';
  const sub = SUBS.find(s => s === asked && (s !== 'today' || running(t))) ?? usual;
  if (sub === 'today') return { t, sub, day: thisDay() };
  const known = [arg, lastDay[t.id], thisDay()].find(d => days.includes(d));
  const day = sub === 'day' ? known || days[0] || null : null;
  if (day) lastDay[t.id] = day;
  return { t, sub, day };
}

function focusAsked() {
  if (!ui.focus) return;
  const there = document.querySelector<HTMLElement>(`[data-focus="${ui.focus}"]`);
  (there?.matches('span') ? there.querySelector('button') : there)?.focus({ preventScroll: true });
  ui.focus = null;
}
function flush() {
  data.flush();
  flushLists();
  flushDiary();
}
/* Draws again without losing the place on the page. */
export function refresh(move = false) {
  flush();
  const y = scrollY;
  render(move);
  if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' });
  focusAsked();
}
/* Another day of the same screen, without a step in the history. */
export function quiet(to: string) {
  history.replaceState(null, '', to);
  nav.here = here();
  render();
  focusAsked();
}

export function startDragging() {
  dragBetween(document.getElementById('main')!, (key, day, index) => {
    const shown = ui.shown;
    if (!shown) return;
    if (key.startsWith('row:')) return dropRow(key, index);
    if (key.startsWith('stop:')) {
      const s = shown.t.stops.find(y => y.id === +key.slice(5));
      if (s && day) void data.addItem(shown.t, day, s, true);
      return;
    }
    data.move(shown.t, key, day, index);
  });
}

export const planner = {
  // Looked up when called: these modules import each other, so data may start after this one.
  on: (t: Trip | undefined | null) => data.usesPlanner(t),
  has: (t: Trip) => data.hasPlan(t),
  flush,
  planned: (t: Trip) => data.isPlanned(t),
  visited: (t: Trip) => data.visitedFromPlan(t),
  shift: (t: Trip, n: number) => data.shift(t, n),
  dirty: () => !!ui.form?.dirty,
  wouldLose: () => data.wouldLose() || listsUnsaved() || diaryUnsaved(),
  busy: () => data.saving() || !!ui.open || !!ui.adding || !!ui.form || document.body.classList.contains('dragging'),
  /** Called when a screen is drawn anew. */
  enter() {
    const t = state.view.name === 'trip' ? state.trips?.find(x => x.id === state.view.id) : null;
    if (!t || !planner.on(t)) return;
    ui.shown = where(t);
    const { sub } = ui.shown;
    if (sub !== 'day' && ui.adding === 'day') ui.adding = null;
    if (sub === 'stay' || sub === 'transport') ui.form = left.take('form') ?? newForm(t, sub, state.view.arg);
  },
  /** Closes the form; what was in it when it had changes. */
  drop() {
    const { form } = ui;
    ui.form = null;
    return form?.dirty ? form : null;
  },
  /** The account left this page. */
  forget() {
    Object.assign(ui, { open: null, adding: null, removing: false, form: null, shown: null, focus: null });
  },
  /** After moving to another screen: straight to the field or the row that was asked for. */
  arrived() {
    if (!ui.shown) return false;
    const field = document.getElementById('plan-add');
    if (ui.adding === 'day' && field) {
      field.focus();
      return true;
    }
    if (ui.open && ui.shown.sub === 'day')
      document.getElementById(`row-${ui.open}`)?.scrollIntoView({ block: 'center' });
    return false;
  },
  leave(same: boolean) {
    flush();
    ui.shown = null;
    const kept = jumping;
    jumping = false;
    if (!same || !kept) Object.assign(ui, { open: null, adding: null, removing: false });
  },
  map(t: Trip): { pins: PlanPin[]; legs: Leg[]; focus: Target | null } {
    const { sub, day } = where(t);
    const near = data.nearTrip(t);
    const p = data.planOf(t);
    const pins: PlanPin[] = [];
    const legs: Leg[] = [];
    const pinAt = (q: MaybePoint, key: string, tone: PlanPin['tone'], label: string, name: string) => {
      if (data.placed(q)) pins.push({ key, lat: q.lat, lon: q.lon!, tone, label, name });
    };
    type End = MaybePoint & { arrived_by?: Transport['way'] };
    type Ride = Pick<Transport, 'way' | 'from_lat' | 'from_lon' | 'to_lat' | 'to_lon'>;
    const ends = (x: Ride): [End, End] => [
      { lat: x.from_lat, lon: x.from_lon },
      { lat: x.to_lat, lon: x.to_lon, arrived_by: x.way },
    ];
    const path = (points: End[]) => {
      const on = points.filter(data.placed) as (End & { lat: number; lon: number })[];
      for (const [a, b] of pairs(on))
        if (km(a, b) > 0.02) legs.push([a, { lat: b.lat, lon: b.lon, arrived_by: b.arrived_by }]);
    };
    const dayPath = (list: data.Entry[]) => path(list.flatMap((e): End[] => (e.type === 'item' ? [e.x] : ends(e.x))));
    const bed = (s: Stay) => pinAt(s, `stay:${s.id}`, 'bed', '', s.name);
    const taken = () => p.stays.filter(s => s.status !== 'option');
    if (sub === 'day' || sub === 'today') {
      const list = data.entries(t, day);
      if (day) {
        dayPath(list);
        (data.beds(t, day).length ? data.beds(t, day) : data.beds(t, addDays(day, -1))).forEach(bed);
      }
      list.forEach((e, i) => {
        let q: MaybePoint;
        let name: string;
        if (e.type === 'item') [q, name] = [e.x, e.x.title];
        else {
          const [a, b] = ends(e.x);
          q = near(b) ? b : near(a) ? a : b;
          name = q.lat === e.x.to_lat ? e.x.to_name : e.x.from_name;
        }
        pinAt(q, e.key, day ? 'num' : 'dot', day ? String(i + 1) : '', name);
      });
    } else if (sub === 'all' || sub === 'diary' || sub === 'lists') {
      for (const d of data.daysOf(t)) {
        const list = data.entries(t, d);
        dayPath(list);
        for (const e of list) if (e.type === 'item') pinAt(e.x, e.key, 'dot', '', e.x.title);
      }
      taken().forEach(bed);
    } else {
      const form = ui.form;
      taken()
        .filter(s => s.id !== form?.v.id)
        .forEach(bed);
      if (!form)
        for (const [s, l] of data.letters(t))
          pinAt(s, `stay:${s.id}`, 'opt', l, s.price != null ? money(s.price, s.currency) : s.name);
      for (const x of p.transport) if (x.id !== form?.v.id || form?.type !== 'transport') path(ends(x));
      if (form?.type === 'stay') pinAt(form.v, '', 'num', '', form.v.name || form.v.place);
      else if (form) {
        path(ends(form.v));
        ends(form.v).forEach((q, i) => pinAt(q, '', 'dot', '', i ? form.v.to_name : form.v.from_name));
      }
    }
    if (!pins.length) t.stops.filter(data.placed).forEach(s => pinAt(s, '', 'dot', '', s.city!));
    const mine = pins.filter(q => q.key === '');
    const close = ui.form && mine.length ? mine : pins.filter(near).length ? pins.filter(near) : pins;
    return {
      pins,
      legs,
      focus: close.length
        ? { points: close, countries: [], most: 13 }
        : t.stops.length
          ? { points: [], countries: uniq(t.stops.map(s => s.country)), most: 6 }
          : null,
    };
  },
  /** A pin was pressed: show its row. */
  hit(key: string) {
    const shown = ui.shown;
    if (!key || !shown || ui.form?.dirty) return;
    const [type, id] = key.split(':');
    if (shown.sub !== 'day' && type === 'item') {
      const x = data.planOf(shown.t).items.find(y => y.id === +id)!;
      ui.open = key;
      jump(href(shown.t, 'day', x.day!));
      return;
    }
    if (type === 'stay' && shown.sub !== 'bookings') {
      go(href(shown.t, 'stay', id));
      return;
    }
    const li = document.getElementById(`row-${key}`);
    document.querySelector('li.here')?.classList.remove('here');
    li?.classList.add('here');
    li?.scrollIntoView({ block: 'center', behavior: gently() });
  },
  /** What can be done with a place selected on the map. */
  actions(): [label: string, act: (p: Place) => void][] | null {
    if (!ui.shown) return null;
    const { t, day } = ui.shown;
    if (ui.form)
      return ui.form.type === 'stay'
        ? [['Use this place', p => putSpot('where', p)]]
        : [
            ['Use as “From”', p => putSpot('from', p)],
            ['Use as “To”', p => putSpot('to', p)],
          ];
    const later: [string, (p: Place) => void] = ['Keep for later', p => void data.addItem(t, null, p, true)];
    return day ? [[`Add to ${dow(day)} ${+day.slice(8)}`, p => void data.addItem(t, day, p, true)], later] : [later];
  },
};
