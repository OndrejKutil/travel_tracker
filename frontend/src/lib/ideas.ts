/* Comparing and deciding on ideas. */
import { keep } from './app';
import { rpc } from './api';
import { MONTHS, money, plural } from './format';
import { drawMap } from './mapView';
import { state } from './state';
import { update } from './store';
import { toast } from './toast';
import type { Trip, TripFields, Verdict } from './types';

export interface Filter {
  verdict: 'all' | 'open' | Verdict;
  /** 1 to 12, 0 for any. */
  month: number;
  /** Position in LENGTHS from 1, 0 for any. */
  length: number;
  order: number;
}

export const VERDICTS: [Filter['verdict'], string][] = [
  ['all', 'All'],
  ['yes', 'Yes'],
  ['open', 'Not decided'],
  ['later', 'Later'],
  ['no', 'No'],
];
export const LENGTHS = [
  { label: 'Up to 4 days', from: 1, to: 4 },
  { label: '5 to 9 days', from: 5, to: 9 },
  { label: '10 days or more', from: 10, to: Infinity },
];
const rank = (t: Trip) => ['yes', 'open', 'later', 'no'].indexOf(t.verdict || 'open');
export const ORDERS: { label: string; by: (a: Trip, b: Trip) => number }[] = [
  { label: 'Yes first', by: (a, b) => rank(a) - rank(b) },
  // Currencies are not converted: the same currency stays together, unknown costs come last.
  {
    label: 'Cheapest first',
    by: (a, b) =>
      +(a.cost == null) - +(b.cost == null) || a.currency.localeCompare(b.currency) || (a.cost ?? 0) - (b.cost ?? 0),
  },
  { label: 'Shortest first', by: (a, b) => (a.length_days ?? 999) - (b.length_days ?? 999) },
  { label: 'Name', by: (a, b) => a.name.localeCompare(b.name) },
];

export function matching(list: Trip[], f: Filter) {
  const length = LENGTHS[f.length - 1];
  return list
    .filter(
      t =>
        (f.verdict === 'all' || (t.verdict || 'open') === f.verdict) &&
        (!f.month || t.months?.includes(f.month)) &&
        (!length || (t.length_days != null && t.length_days >= length.from && t.length_days <= length.to)),
    )
    .sort(ORDERS[f.order].by);
}

/** [5, 6, 9] as "May to June, September"; December runs on into January. */
export function monthsText(months: number[] = []) {
  if (months.length === 12) return 'Any month';
  const has = new Set(months);
  const after = (m: number) => (m % 12) + 1;
  const before = (m: number) => ((m + 10) % 12) + 1;
  return [...has]
    .filter(m => !has.has(before(m)))
    .sort((a, b) => a - b)
    .map(first => {
      let end = first;
      while (has.has(after(end))) end = after(end);
      return first === end ? MONTHS[first - 1] : `${MONTHS[first - 1]} to ${MONTHS[end - 1]}`;
    })
    .join(', ');
}

/** When it is good, and whatever was noted about it. */
export const ideaWhen = (t: TripFields) =>
  [monthsText(t.months), t.timing]
    .filter((x, i, all) => x && (!i || x.toLowerCase() !== all[0].toLowerCase()))
    .join('. ');

export const ideaSize = (t: TripFields) =>
  [t.length_days && plural(t.length_days, 'day'), t.cost != null && money(t.cost, t.currency)]
    .filter(Boolean)
    .join(', ');

/** Yes, later or no; the same answer again takes it back. */
export async function decide(t: Trip, answer: Verdict) {
  const old = t.verdict ?? null;
  const next = old === answer ? null : answer;
  const put = (v: Verdict | null) => {
    const now = state.trips!.find(x => x.id === t.id);
    if (now) now.verdict = v;
    keep({ trips: state.trips! });
    update();
    if (!document.getElementById('stage')?.hidden) drawMap(false);
  };
  put(next);
  try {
    await rpc('travel_update_trip', { p_id: t.id, p: { verdict: next } });
  } catch (x) {
    put(old);
    toast(`Not saved: ${(x as Error).message}`);
  }
}
