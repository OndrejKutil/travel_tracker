import { max, rollups } from 'd3-array';
import { Icon } from '../components/Icon';
import { ScopePicker, YearPicker } from '../components/Pickers';
import { PlaceRows } from '../components/PlaceRows';
import { metres, plural, uniq } from '../lib/format';
import { map } from '../lib/map';
import { state } from '../lib/state';
import {
  been,
  countryName,
  hasRegions,
  isLocal,
  KIND_LIST,
  KINDS,
  regionsBeen,
  regionVisits,
  visited,
  where,
} from '../lib/trips';
import type { Kind } from '../lib/types';
import type { Page } from './types';

const TITLES: Partial<Record<Kind, string>> = {
  city: 'Cities',
  peak: 'Peaks',
  sight: 'Sights',
  stay: 'Places to stay',
};
const none = <p className="muted">Nothing here yet.</p>;

const yearOf = (d?: string | null) => (d || '').slice(0, 4);
const last = (trips: number, year?: string) => (trips > 1 && year ? `last in ${year}` : year);

function Regions() {
  const rows = map
    .regions()
    .map(r => ({ ...r, trips: regionVisits(r.id) }))
    .sort((a, b) => b.trips.length - a.trips.length || a.name.localeCompare(b.name));
  return (
    <PlaceRows
      rows={rows.map(r => ({
        key: r.id,
        href: r.trips.length ? `/region/${r.id}` : null,
        name: r.name,
        about: r.trips.length
          ? uniq(
              r.trips
                .flatMap(t => t.stops)
                .filter(s => s.city && isLocal(s) && map.region(s) === r.id)
                .map(s => s.city),
            ).join(', ')
          : 'Not yet',
        side: r.trips.length > 0 && plural(r.trips.length, 'trip'),
        small: last(r.trips.length, yearOf(r.trips[0]?.start)),
      }))}
    />
  );
}

function Countries() {
  const rows = rollups(
    been().flatMap(t => t.stops.map(s => ({ t, s }))),
    v => ({
      n: uniq(v.map(x => x.t.id)).length,
      names: uniq(v.map(x => x.s.city).filter(Boolean)),
      last: max(v, x => yearOf(x.s.arrived || x.t.start)),
    }),
    x => x.s.country,
  ).sort((a, b) => b[1].n - a[1].n || countryName(a[0]).localeCompare(countryName(b[0])));
  if (!rows.length) return none;
  return (
    <PlaceRows
      rows={rows.map(([c, r]) => ({
        key: c,
        href: `/country/${c}`,
        name: countryName(c),
        about: r.names.join(', ') || 'No places noted',
        side: plural(r.n, 'trip'),
        small: last(r.n, r.last),
      }))}
    />
  );
}

function OfKind({ kind }: { kind: Kind | 'favourites' }) {
  const high = kind === 'peak';
  const rows = visited(kind).sort((a, b) =>
    high ? (b.elevation || 0) - (a.elevation || 0) : a.city!.localeCompare(b.city!),
  );
  return (
    <PlaceRows
      rows={rows.map(p => {
        const trips = p.trips.length > 1 ? plural(p.trips.length, 'trip') : p.trips[0].name;
        const height = high && p.elevation != null;
        return {
          key: `${p.country}|${p.city}`,
          href: `/trip/${p.trips[0].id}`,
          name: p.city!,
          about: where(p),
          side: height ? metres(p.elevation!) : trips,
          small: height ? trips : last(p.trips.length, yearOf(p.trips[0].start)),
        };
      })}
    />
  );
}

export function placesPage(): Page {
  const { scope, view } = state;
  type Tab = readonly [key: string, text: string, count: number];
  const countries = uniq(been().flatMap(t => t.stops.map(s => s.country))).length;
  const all: (Tab | false)[] = [
    scope !== 'local' && (['countries', 'Countries', countries] as const),
    hasRegions() && scope !== 'abroad' && (['regions', 'Regions', regionsBeen().length] as const),
    ...KIND_LIST.map(k => [k, TITLES[k] || KINDS[k][0], visited(k).length] as const),
    ['favourites', 'Favourites', visited('favourites').length] as const,
  ];
  const tabs = all.filter((t): t is Tab => !!t && (!!t[2] || t[0] === 'countries' || t[0] === 'regions'));
  const tab = (tabs.find(t => t[0] === view.id) || tabs[0])?.[0];
  return {
    top: (
      <>
        <div className="row">
          <h1>Places</h1>
          <div className="row">
            <ScopePicker />
            <YearPicker />
          </div>
        </div>
        {tabs.length > 1 && (
          <nav className="chips" aria-label="Kinds of places">
            {tabs.map(([k, text, n]) => (
              <a key={k} className="chip" href={`/places/${k}`} aria-current={k === tab ? 'page' : undefined}>
                {(k in KINDS || k === 'favourites') && <Icon name={k === 'favourites' ? 'star' : k} />}
                {text} <span className="count">{n}</span>
              </a>
            ))}
          </nav>
        )}
      </>
    ),
    body:
      tab === 'regions' ? (
        <Regions />
      ) : tab === 'countries' ? (
        <>
          <Countries />
          <a className="link" href="/new-countries">
            Tick more countries
          </a>
        </>
      ) : tab ? (
        <OfKind key={tab} kind={tab as Kind} />
      ) : (
        none
      ),
  };
}
