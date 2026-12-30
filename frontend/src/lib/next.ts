/* The trip that is on now, or the one that comes next. */
import { addDays, plural, today } from './format';
import { ahead, real } from './trips';
import type { Trip } from './types';

type Dates = Pick<Trip, 'start' | 'end'>;
const exact = (d: string | null) => d?.length === 10;
const lastDay = (t: Dates) => (exact(t.end) ? t.end! : t.start!);
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export const isOn = (t: Dates) => exact(t.start) && t.start! <= today() && lastDay(t) >= today();
/** "May" comes after the exact days in it, which are known. */
const order = (t: Trip) => t.start!.padEnd(10, '~');
export const planned = () =>
  real()
    .filter(ahead)
    .sort((a, b) => (order(a) < order(b) ? -1 : 1));
/** Of two trips on the same day, the one that started last. */
export const nextTrip = (): Trip | undefined =>
  real()
    .filter(isOn)
    .sort((a, b) => b.start!.localeCompare(a.start!))[0] || planned()[0];

/** "Day 3 of 6", "Tomorrow" or "In 12 days". Nothing when only the month or year is known. */
export function countdown(t: Dates) {
  if (!exact(t.start)) return '';
  const now = today();
  if (isOn(t)) {
    const all = between(t.start!, lastDay(t)) + 1;
    return all > 1 ? `Day ${between(t.start!, now) + 1} of ${all}` : 'Today';
  }
  if (t.start! <= now) return '';
  return t.start === addDays(now, 1) ? 'Tomorrow' : `In ${plural(between(now, t.start!), 'day')}`;
}
