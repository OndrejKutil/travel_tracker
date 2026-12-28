/* What matters now, during a trip. */
import { timeNow, today } from '../format';
import type { MaybePoint, Stay, Trip } from '../types';
import { entries, exact, placed, planOf, type Entry } from './data';

/* Whoever writes about the day past midnight stays on that day until they are done. */
let held: string | null = null;
export const thisDay = () => held ?? today();
export const hold = (day: string | null) => {
  held = day;
};

const end = (t: Trip) => (exact(t.end) ? t.end : t.start);
export const running = (t: Trip) => !t.idea && exact(t.start) && t.start <= thisDay() && thisDay() <= end(t)!;

const minutes = (at: string) => +at.slice(0, 2) * 60 + +at.slice(3, 5);
const clock = (m: number) => [m / 60, m % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
/** Things have no end, so one counts as going on for this long, unless the next one starts. */
const LASTS = 180;
const ends = (e: Entry) =>
  e.type === 'transport' && e.x.arrives_at
    ? e.x.arrives_on! > e.x.leaves_on
      ? '24:00'
      : e.x.arrives_at
    : clock(Math.min(minutes(e.at!) + LASTS, 1440));

export interface Moment {
  current: Entry | null;
  next: Entry | null;
  rest: Entry[];
  /** When this is no longer right. */
  until: string;
}

export function momentOf(t: Trip, day: string, at = day === today() ? timeNow() : '23:59'): Moment {
  const list = entries(t, day);
  const night = planOf(t).transport.find(x => x.leaves_on < day && x.arrives_on === day && (x.arrives_at || '') > at);
  const started = list.findLastIndex(e => e.at && e.at <= at);
  const going = list[started];
  const current: Entry | null =
    going && ends(going) > at
      ? going
      : night
        ? { key: `transport:${night.id}`, type: 'transport', x: night, at: night.leaves_at }
        : null;
  // Without a time, it is still to come when everything before it has not started or is going on.
  const ahead = list.filter((e, i) => (e.at ? e.at > at : i > started));
  const timed = ahead.filter(e => e.at).sort((a, b) => a.at!.localeCompare(b.at!));
  const sorted = ahead.map(e => (e.at ? timed.shift()! : e));
  // A day without any times has an order, but no "next".
  const plain = !list.some(e => e.at);
  const until = [
    ...list.flatMap(e => (e.at ? [e.at, ends(e)] : [])),
    ...(night?.arrives_at ? [night.arrives_at] : []),
    '24:00',
  ]
    .filter(x => x > at)
    .sort()[0];
  return { current, next: plain ? null : (sorted[0] ?? null), rest: plain ? sorted : sorted.slice(1), until };
}

/** Opens the maps app of the phone, or its page, with the way there. */
const way = (p: MaybePoint, name: string) =>
  placed(p) || name
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(placed(p) ? `${p.lat},${p.lon}` : name)}`
    : null;
/** Where to be for it: for a drive that is where it goes, for other transport where it leaves from. */
export function wayTo(e: Entry): { to: string; href: string } | null {
  if (e.type === 'item') return placed(e.x) ? { to: e.x.title, href: way(e.x, '')! } : null;
  const x = e.x;
  const [to, p] =
    x.way === 'car'
      ? [x.to_name, { lat: x.to_lat, lon: x.to_lon }]
      : [x.from_name, { lat: x.from_lat, lon: x.from_lon }];
  return { to, href: way(p, to)! };
}
export const wayToBed = (s: Stay) => way(s, s.place && (s.place === s.name ? s.place : `${s.name}, ${s.place}`));
