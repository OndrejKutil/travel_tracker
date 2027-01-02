/* Questions asked about the trips: which are shown, visited, wanted, and how to say so. */
import { range as sequence } from 'd3-array';
import { map } from './map';
import { plural, range, today, uniq } from './format';
import { state } from './state';
import { storage } from './storage';
import type { Kind, Place, Stop, Trip, TripFields, Way } from './types';

export const KINDS: Record<Kind, [one: string, many: string]> = {
  city: ['City or town', 'cities'],
  peak: ['Peak', 'peaks'],
  nature: ['Nature', 'nature'],
  sight: ['Sight', 'sights'],
  food: ['Food', 'food'],
  stay: ['Place to stay', 'stays'],
  other: ['Other', 'other'],
};
export const KIND_LIST = Object.keys(KINDS) as Kind[];
export const WAYS: Record<Way, string> = {
  plane: 'Plane',
  train: 'Train',
  bus: 'Bus',
  car: 'Car',
  boat: 'Boat',
  bike: 'Bike',
  foot: 'On foot',
};
/** The most used ones, on top of the list. The database takes any code. */
export const CURRENCIES = ['CZK', 'EUR', 'USD', 'GBP', 'PLN', 'HUF', 'CHF', 'JPY'];
export const MORE_CURRENCIES =
  'AED ALL AMD ARS AUD AZN BAM BRL CAD CLP CNY COP CRC CUP DKK DOP EGP GEL HKD IDR ILS INR ISK JOD KES KRW KZT LKR MAD MDL MKD MUR MXN MYR NAD NOK NPR NZD OMR PEN PHP QAR RON RSD SAR SEK SGD THB TND TRY TWD TZS UAH UZS VND ZAR'.split(
    ' ',
  );
const STOP_FIELDS = [
  'id',
  'country',
  'city',
  'lat',
  'lon',
  'kind',
  'area',
  'elevation',
  'arrived_by',
  'favourite',
  'arrived',
  'left',
  'notes',
] as const;
/** A stop as the database takes it. */
export const stored = (s: Stop) => Object.fromEntries(STOP_FIELDS.filter(k => s[k] !== undefined).map(k => [k, s[k]]));

export const countryName = (c: string) => state.countries[c] || c;
export const stopName = (s: Pick<Stop, 'city' | 'country'>) => s.city || countryName(s.country);
export const where = (s: Stop) =>
  s.city
    ? uniq([s.area, countryName(s.country)])
        .filter(Boolean)
        .join(', ')
    : 'Whole country';
export const newStop = (p: Place): Stop => ({
  country: p.country!,
  city: p.city || null,
  lat: p.lat,
  lon: p.lon,
  kind: (p.kind as Kind) || 'city',
  area: p.area || '',
  elevation: p.elevation ?? null,
  arrived_by: null,
  favourite: false,
  arrived: null,
  left: null,
  notes: '',
});
export const days = (t: TripFields) =>
  t.start?.length === 10 && t.end?.length === 10
    ? Math.round((Date.parse(t.end) - Date.parse(t.start)) / 864e5) + 1
    : null;
export const yearsOf = (t: TripFields) => {
  const a = t.start?.slice(0, 4) || t.end?.slice(0, 4);
  const b = t.end?.slice(0, 4) || a;
  return a ? sequence(+a, +b! + 1).map(String) : [];
};
export const listing = (t: Trip) => (t.stops.length ? uniq(t.stops.map(stopName)).join(', ') : 'No places yet');
export const whenOf = (t: TripFields) => (t.idea ? t.timing : range(t.start, t.end));

/** Planned, not visited yet. */
export const ahead = (t: TripFields) => !!t.start && t.start > today().slice(0, t.start.length);
export const real = () => state.trips!.filter(t => !t.idea);
export const ideas = () => state.trips!.filter(t => t.idea);
export const wanted = () => [...ideas(), ...real().filter(ahead)];

/* The switch: abroad or the home country. A trip through both shows in both, each with its own part. */
export const setScope = (scope: 'abroad' | 'local') => {
  state.scope = scope;
  storage.set('travel.scope', scope);
};
export const homeCountry = () => state.home?.country || 'CZ';
export const isLocal = (s: { country: string }) => s.country === homeCountry();
export const hasRegions = () => homeCountry() === 'CZ';
/* Until a home is marked, every country counts as abroad. */
const inScope = (s: { country: string }) => (state.scope === 'local' ? isLocal(s) : !state.home || !isLocal(s));
export const inCurrentScope = inScope;
export const scoped = (list: Trip[]) =>
  list.filter(t => t.stops.some(inScope) || (!t.stops.length && state.scope === 'abroad'));
export const shown = () => scoped(real().filter(t => !state.year || yearsOf(t).includes(state.year)));
const beenAll = () => real().filter(t => (!state.year || yearsOf(t).includes(state.year)) && !ahead(t));
/** The visited trips, each with only the stops of the chosen side of the switch. */
export const been = () =>
  shown()
    .filter(t => !ahead(t))
    .map(t => ({ ...t, stops: t.stops.filter(inScope) }));

export const regionName = (id: string) => map.regions().find(r => r.id === id)?.name || id;
export const regionVisits = (id: string) =>
  beenAll().filter(t => t.stops.some(s => isLocal(s) && map.region(s) === id));
export const regionsBeen = () =>
  uniq(
    beenAll()
      .flatMap(t => t.stops)
      .filter(isLocal)
      .map(s => map.region(s)),
  ).filter((id): id is string => !!id);
export const visits = (c: string) => (state.trips ? beenAll() : []).filter(t => t.stops.some(s => s.country === c));
/* Whether there is a page about it, whatever year is chosen. */
const everBeen = () => (state.trips ? real().filter(t => !ahead(t)) : []);
export const visitedEver = (c: string) => everBeen().some(t => t.stops.some(s => s.country === c));
export const regionEver = (id: string) => everBeen().some(t => t.stops.some(s => isLocal(s) && map.region(s) === id));
export const plansFor = (c: string) => (state.trips ? wanted() : []).filter(t => t.stops.some(s => s.country === c));

export const keyOf = (s: Stop) => `${s.country}|${s.city}|${s.lat!.toFixed(2)}|${s.lon!.toFixed(2)}`;
export const tripsAt = (key: string) =>
  state.trips!.filter(t => t.stops.some(s => s.lat != null && s.city && keyOf(s) === key));

export type VisitedPlace = Stop & { trips: Trip[] };
/** Every place visited, once, with the trips it was on. */
export function visited(kind: Kind | 'favourites') {
  const all = new Map<string, VisitedPlace>();
  for (const t of been())
    for (const s of t.stops)
      if (s.city && (kind === 'favourites' ? s.favourite : s.kind === kind)) {
        const k = `${s.country}|${s.city}`;
        if (!all.has(k)) all.set(k, { ...s, trips: [] });
        const p = all.get(k)!;
        if (!p.trips.includes(t)) p.trips.push(t);
        p.elevation ??= s.elevation;
      }
  return [...all.values()];
}

export function homeTitle() {
  if (state.scope === 'abroad')
    return plural(uniq(been().flatMap(t => t.stops.map(s => s.country))).length, 'country', 'countries');
  if (!hasRegions()) return plural(visited('city').length, 'city', 'cities');
  return map.regions().length ? `${regionsBeen().length} of 14 regions` : countryName(homeCountry());
}

/** The days other trips took, so they show in the calendar. */
export function takenDays(except?: number | string | null) {
  const out = new Set<string>();
  for (const t of real())
    if (t.id !== except && t.start?.length === 10) {
      const end = Date.parse(t.end?.length === 10 ? t.end : t.start);
      for (let d = Date.parse(t.start), i = 0; d <= end && i < 400; d += 864e5, i++)
        out.add(new Date(d).toISOString().slice(0, 10));
    }
  return out;
}
