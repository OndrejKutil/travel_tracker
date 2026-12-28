/* Comparing ideas. */
import { MONTHS, money, plural } from './format';
import type { Trip, TripFields } from './types';

export interface Filter {
  /** 1 to 12, 0 for any. */
  month: number;
  /** Position in LENGTHS from 1, 0 for any. */
  length: number;
  order: number;
}

export const LENGTHS = [
  { label: 'Up to 4 days', from: 1, to: 4 },
  { label: '5 to 9 days', from: 5, to: 9 },
  { label: '10 days or more', from: 10, to: Infinity },
];
export const ORDERS: { label: string; by: (a: Trip, b: Trip) => number }[] = [
  { label: 'By name', by: (a, b) => a.name.localeCompare(b.name) },
  // Currencies are not converted: the same currency stays together, unknown costs come last.
  {
    label: 'Cheapest first',
    by: (a, b) =>
      +(a.cost == null) - +(b.cost == null) || a.currency.localeCompare(b.currency) || (a.cost ?? 0) - (b.cost ?? 0),
  },
  { label: 'Shortest first', by: (a, b) => (a.length_days ?? 999) - (b.length_days ?? 999) },
];

export function matching(list: Trip[], f: Filter) {
  const length = LENGTHS[f.length - 1];
  return list
    .filter(
      t =>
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
