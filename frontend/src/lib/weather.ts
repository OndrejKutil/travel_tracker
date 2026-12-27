import { server } from './api';
import { today } from './format';
import type { Trip } from './types';

/** The days spent at a place, if they are known exactly and over. */
function daysAt(t: Trip, i: number): [string, string] | null {
  const s = t.stops[i];
  const day = (x?: string | null) => (x?.length === 10 ? x : null);
  const only = t.stops.length === 1;
  const from = day(s.arrived) || (only ? day(t.start) : null);
  const to = day(s.left) || day(t.stops[i + 1]?.arrived) || (i === t.stops.length - 1 ? day(t.end) : null) || from;
  return from && to && to >= from && to < today() && s.lat != null ? [from, to] : null;
}

export function weatherPath(t: Trip, i: number) {
  const span = daysAt(t, i);
  const s = t.stops[i];
  return span && `/api/weather?lat=${s.lat!.toFixed(1)}&lon=${s.lon!.toFixed(1)}&start=${span[0]}&end=${span[1]}`;
}

export interface Weather {
  low: number;
  high: number;
  sky: string;
  days: number;
  wet: number;
}
export const weather = (path: string) => server<Weather | null>(path);
