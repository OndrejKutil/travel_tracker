/* The forms of a stay and of transport: what they start with and how they are saved. */
import { drawMap } from '../mapView';
import { addDays } from '../format';
import { state } from '../state';
import type { Place, Stay, Transport, Trip } from '../types';
import { arrange, byTime, daysOf, entries, missing, planOf, send } from './data';
import { ui } from './screen';

/* The text fields hold what was typed, which for a time may be nonsense (undefined). */
export type StayValues = Omit<Stay, 'id' | 'check_in' | 'check_out'> & {
  id?: number;
  check_in: string | null;
  check_out: string | null;
};
export type TransportValues = Omit<Transport, 'id' | 'leaves_on' | 'position'> & {
  id?: number;
  leaves_on: string | null;
  position?: number;
};
export type PlanForm = { t: Trip; dirty: boolean } & (
  | { type: 'stay'; v: StayValues; old: Stay | null }
  | {
      type: 'transport';
      v: TransportValues;
      old: Transport | null;
      /** The day it arrives, once somebody picked it. Until then it follows from the times. */
      own: string | null;
    }
);

/** Without a picked day: an earlier time than it leaves means the next day. */
export const usualArrival = (v: Pick<TransportValues, 'leaves_on' | 'leaves_at' | 'arrives_at'>) =>
  v.leaves_on && v.arrives_at
    ? v.leaves_at && v.arrives_at < v.leaves_at
      ? addDays(v.leaves_on, 1)
      : v.leaves_on
    : null;

export function newForm(t: Trip, type: 'stay' | 'transport', arg = ''): PlanForm {
  const p = planOf(t);
  const id = /^\d+$/.test(arg) ? +arg : null;
  const day = arg.length === 10 ? arg : null;
  const last = [...p.stays, ...p.transport].at(-1);
  const currency = last?.currency || t.currency || state.profile.currency;
  if (type === 'stay') {
    const old = p.stays.find(x => x.id === id) || null;
    const lack = missing(t);
    const from = day || lack[0] || null;
    let to = from;
    while (to && lack.includes(addDays(to, 1))) to = addDays(to, 1);
    const v: StayValues = old
      ? { ...old }
      : {
          name: '',
          status: 'booked',
          check_in: from,
          check_out: from && addDays(to!, 1),
          check_in_at: null,
          place: '',
          lat: null,
          lon: null,
          price: null,
          currency,
          cancel_by: null,
          link: '',
          notes: '',
        };
    return { t, type, v, old, dirty: false };
  }
  const old = p.transport.find(x => x.id === id) || null;
  if (old)
    return {
      t,
      type,
      v: { ...old },
      old,
      own: old.arrives_on === usualArrival(old) ? null : old.arrives_on,
      dirty: false,
    };
  const days = daysOf(t);
  const out = p.transport.length === 1 ? p.transport[0] : null; // the second one is usually the way back
  const v: TransportValues = {
    way: 'plane',
    status: 'booked',
    from_name: '',
    from_lat: null,
    from_lon: null,
    to_name: '',
    to_lat: null,
    to_lon: null,
    leaves_on: day || (out && days.at(-1)! > out.leaves_on ? days.at(-1) : days[0]) || null,
    leaves_at: null,
    arrives_on: null,
    arrives_at: null,
    price: null,
    currency,
    number: '',
    baggage: '',
    seat: '',
    terminal: '',
    code: '',
    link: '',
    notes: '',
  };
  if (out && v.leaves_on === days.at(-1))
    Object.assign(v, {
      way: out.way,
      from_name: out.to_name,
      from_lat: out.to_lat,
      from_lon: out.to_lon,
      to_name: out.from_name,
      to_lat: out.from_lat,
      to_lon: out.from_lon,
      baggage: out.baggage,
    });
  return { t, type, v, old, own: null, dirty: false };
}

export function formChanged(form: PlanForm) {
  form.dirty = true;
  drawMap(false);
}

/** The three places of the forms, each a name with a point on the map. */
export const SPOTS = {
  where: ['place', 'lat', 'lon'],
  from: ['from_name', 'from_lat', 'from_lon'],
  to: ['to_name', 'to_lat', 'to_lon'],
} as const;

export function setSpot(spot: keyof typeof SPOTS, name: string, lat: number | null, lon: number | null) {
  const [n, la, lo] = SPOTS[spot];
  Object.assign(ui.form!.v, { [n]: name, [la]: lat, [lo]: lon });
}
/** A place picked on the map goes into a field of the form. */
export function putSpot(spot: keyof typeof SPOTS, p: Place) {
  setSpot(spot, p.city || '', p.lat, p.lon);
  const input = document.getElementById(spot) as HTMLInputElement;
  input.value = p.city || '';
  formChanged(ui.form!);
  drawMap(true);
}

export interface Problem {
  message: string;
  field?: string;
}

/** Checks and tidies the values; says what is wrong. */
export function check(form: PlanForm): Problem | null {
  const fail = (message: string, field?: string) => ({ message, field });
  if (form.type === 'stay') {
    const { v } = form;
    if (!v.name.trim()) v.name = v.place;
    if (!v.name.trim()) return fail('Give the place a name.', 'name');
    if (!v.check_in || !v.check_out || v.check_out <= v.check_in)
      return fail('Pick the day you check in and the day you check out.');
  } else {
    const { v } = form;
    if (!v.from_name.trim()) return fail('Where does it leave from?', 'from');
    if (!v.to_name.trim()) return fail('Where does it go?', 'to');
    if (!v.leaves_on) return fail('Pick the day it leaves.');
    // Over the date line it may arrive the day before.
    if (form.own && form.own < addDays(v.leaves_on, -1))
      return fail('It arrives before it leaves. Change one of the days.');
  }
  const v = form.v as unknown as Record<string, unknown>;
  for (const [k, id] of [
    ['check_in_at', 'in'],
    ['leaves_at', 'leaves'],
    ['arrives_at', 'arrives'],
  ])
    if (k in v && v[k] === undefined) return fail('Write the time like 9:30.', id);
  if (Number.isNaN(form.v.price)) return fail('Write the price as a number, for example 1450.', 'price');
  form.v.link = form.v.link.trim();
  if (form.v.link && !/^https?:\/\//i.test(form.v.link)) form.v.link = `https://${form.v.link}`;
  if (/\s/.test(form.v.link)) return fail('That does not look like a link.', 'link');
  if (form.type === 'transport') {
    form.v.arrives_on = form.own ?? usualArrival(form.v);
  }
  return null;
}

export async function saveForm(form: PlanForm) {
  const { t, type, v, old } = form;
  const id = await send<number>('travel_plan_save', { p_trip: t.id, p_type: type, p: v });
  const list = planOf(t)[type === 'stay' ? 'stays' : 'transport'] as { id: number }[];
  const kept = { position: 1e5, ...v, id, ...(type === 'stay' ? { name: v.name.trim() } : {}) };
  const i = old ? list.findIndex(x => x.id === old.id) : -1; // the list may have been fetched again
  if (i < 0) list.push(kept);
  else list[i] = kept;
  if (form.type === 'transport') {
    const next = form.v;
    if (!form.old || form.old.leaves_on !== next.leaves_on || form.old.leaves_at !== next.leaves_at) {
      const key = `transport:${id}`;
      const rest = entries(t, next.leaves_on).filter(e => e.key !== key);
      const keys = rest.map(e => e.key);
      keys.splice(byTime(rest, next.leaves_at), 0, key);
      void arrange(t, next.leaves_on, keys);
    }
  }
}
