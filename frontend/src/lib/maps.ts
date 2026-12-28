/* Opening a place or a way in the maps app of one's choice. */
import { native } from './native';
import { placed } from './planner/data';
import { storage } from './storage';
import { createSignal } from './store';
import type { Item, MaybePoint, Stay, Transport } from './types';

export type MapsApp = 'google' | 'apple' | 'mapy';
export const APPS: Record<MapsApp, string> = { google: 'Google Maps', apple: 'Apple Maps', mapy: 'Mapy.com' };

/** A point, a name to search for, or both. */
export interface End {
  name: string;
  at: { lat: number; lon: number } | null;
}
export interface Way {
  label: string;
  /** Without it, the way starts where the person is. */
  from?: End;
  to: End;
  by?: 'transit' | 'driving';
  /** Only show it. */
  show?: boolean;
}
export interface Asked {
  title: string;
  sub: string;
  ways: Way[];
}

const end = (p: MaybePoint, name: string): End | null =>
  placed(p) || name ? { name, at: placed(p) ? { lat: p.lat, lon: p.lon } : null } : null;

const text = (e: End) => (e.at ? `${e.at.lat},${e.at.lon}` : e.name);
const query = (o: Record<string, string | undefined>) =>
  Object.entries(o)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
    .join('&');

export function linkTo(app: MapsApp, { from, to, by, show }: Way): string {
  if (app === 'google')
    return show
      ? `https://www.google.com/maps/search/?${query({ api: '1', query: text(to) })}`
      : `https://www.google.com/maps/dir/?${query({ api: '1', origin: from && text(from), destination: text(to), travelmode: by })}`;
  if (app === 'apple')
    return show
      ? `https://maps.apple.com/?${query({ ll: to.at ? text(to) : undefined, q: to.name || 'Place' })}`
      : `https://maps.apple.com/?${query({ saddr: from && text(from), daddr: text(to), dirflg: by && (by === 'transit' ? 'r' : 'd') })}`;
  // Mapy.com takes the longitude first, and a route only between points.
  const point = (e: End) => `${e.at!.lon},${e.at!.lat}`;
  if (!to.at || (from && !from.at))
    return `https://mapy.com/fnc/v1/search?${query({ mapset: 'outdoor', query: to.name })}`;
  return show
    ? `https://mapy.com/fnc/v1/showmap?${query({ mapset: 'outdoor', center: point(to), zoom: '16', marker: 'true' })}`
    : `https://mapy.com/fnc/v1/route?${query({ mapset: 'outdoor', start: from && point(from), end: point(to), routeType: from ? 'car_fast' : 'foot_fast' })}`;
}

const both = (to: End): Way[] => [
  { label: 'Directions', to },
  { label: 'Show the place', to, show: true },
];
export function forItem(x: Item): Asked | null {
  const to = placed(x) && end(x, x.title);
  return to ? { title: x.title, sub: x.area, ways: both(to) } : null;
}
export function forStay(s: Stay): Asked | null {
  const to = end(s, s.place && (s.place === s.name ? s.place : `${s.name}, ${s.place}`));
  return to && { title: s.name, sub: s.place === s.name ? '' : s.place, ways: both(to) };
}
const START: Record<Transport['way'], string> = {
  plane: 'To the airport',
  train: 'To the station',
  bus: 'To the bus',
  boat: 'To the port',
  car: 'Directions',
};
export function forRide(x: Transport): Asked | null {
  const from = end({ lat: x.from_lat, lon: x.from_lon }, x.from_name);
  const to = end({ lat: x.to_lat, lon: x.to_lon }, x.to_name);
  if (!from || !to) return null;
  const car = x.way === 'car';
  const whole: Way = { label: 'Whole route', from, to, by: car ? 'driving' : 'transit' };
  return {
    title: `${x.from_name} to ${x.to_name}`,
    sub: x.leaves_at ? `Leaves ${x.leaves_at}` : '',
    // A drive is about where it goes, the others about where they leave from. No maps app shows a flight or a ferry well.
    ways: [{ label: START[x.way], to: car ? to : from }, ...(x.way === 'plane' || x.way === 'boat' ? [] : [whole])],
  };
}

/* ---------- which app ---------- */
export const fixedApp = () => storage.get<MapsApp>('travel.maps');
export const fixApp = (app: MapsApp | null) => storage.set('travel.maps', app);
const LAST = 'travel.maps.last';
export const lastApp = () => storage.get<MapsApp>(LAST);

let installed: MapsApp[] | null = null;
if (native)
  void native<MapsApp[]>('mapsApps').then(
    list => (installed = list),
    () => {},
  );
/** The last one used comes first. The app on the phone knows which ones are there, a browser does not. */
export const choices = (): MapsApp[] => {
  const all = (Object.keys(APPS) as MapsApp[]).filter(a => !installed?.length || installed.includes(a));
  const last = lastApp();
  return last && all.includes(last) ? [last, ...all.filter(a => a !== last)] : all;
};
export const used = (app: MapsApp) => storage.set(LAST, app);

/* ---------- the panel ---------- */
export const mapsSignal = createSignal();
export const panel = { asked: null as Asked | null, way: 0, by: null as HTMLElement | null };
export function openMaps(asked: Asked, by: HTMLElement) {
  const app = fixedApp();
  if (app) {
    window.open(linkTo(app, asked.ways[0]), '_blank', 'noopener');
    return;
  }
  Object.assign(panel, { asked, way: 0, by });
  mapsSignal.emit();
}
