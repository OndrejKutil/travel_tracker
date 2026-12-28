import { max, rollups } from 'd3-array';
import { Icon } from '../components/Icon';
import { ScopePicker, YearPicker } from '../components/Pickers';
import { Table } from '../components/Table';
import { metres, uniq } from '../lib/format';
import { map } from '../lib/map';
import { state } from '../lib/state';
import { been, countryName, hasRegions, isLocal, KIND_LIST, KINDS, regionVisits, visited, where } from '../lib/trips';
import type { Kind } from '../lib/types';
import type { Page } from './types';

const TITLES: Partial<Record<Kind, string>> = {
  city: 'Cities',
  peak: 'Peaks',
  sight: 'Sights',
  stay: 'Places to stay',
};
const none = <p className="muted">Nothing here yet.</p>;

function Regions() {
  const rows = map
    .regions()
    .map(r => ({ ...r, trips: regionVisits(r.id) }))
    .sort((a, b) => b.trips.length - a.trips.length || a.name.localeCompare(b.name));
  return (
    <Table
      heads={[['Region', 'w28'], ['Places'], ['Last visit', 'w18'], ['Trips', 'num w12']]}
      rows={rows.map(r => ({
        key: r.id,
        href: r.trips.length ? `/region/${r.id}` : null,
        name: r.name,
        cells: [
          r.trips.length
            ? uniq(
                r.trips
                  .flatMap(t => t.stops)
                  .filter(s => s.city && isLocal(s) && map.region(s) === r.id)
                  .map(s => s.city),
              ).join(', ')
            : 'Not yet',
          (r.trips[0]?.start || '').slice(0, 4),
          String(r.trips.length || ''),
        ],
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
      last: max(v, x => (x.s.arrived || x.t.start || '').slice(0, 4)),
    }),
    x => x.s.country,
  ).sort((a, b) => b[1].n - a[1].n || countryName(a[0]).localeCompare(countryName(b[0])));
  if (!rows.length) return none;
  return (
    <Table
      heads={[['Country', 'w28'], ['Places'], ['Last visit', 'w18'], ['Trips', 'num w12']]}
      rows={rows.map(([c, r]) => ({
        href: `/country/${c}`,
        name: countryName(c),
        cells: [r.names.join(', ') || 'No places noted', r.last, String(r.n)],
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
    <Table
      heads={[[high ? 'Peak' : 'Place', 'w28'], ['Trips'], ['Where', 'w28'], [high ? 'Height' : 'Last visit', 'w18']]}
      rows={rows.map(p => ({
        key: `${p.country}|${p.city}`,
        href: `/trip/${p.trips[0].id}`,
        name: p.city,
        cells: [
          p.trips.map(t => t.name).join(', '),
          where(p),
          high ? (p.elevation != null ? metres(p.elevation) : '') : (p.trips[0].start || '').slice(0, 4),
        ],
      }))}
    />
  );
}

export function placesPage(): Page {
  const { scope, view } = state;
  type Tab = readonly [key: string, text: string, count: number];
  const all: (Tab | false)[] = [
    scope !== 'local' && (['countries', 'Countries', 1] as const),
    hasRegions() && scope !== 'abroad' && (['regions', 'Regions', 1] as const),
    ...KIND_LIST.map(k => [k, TITLES[k] || KINDS[k][0], visited(k).length] as const),
    ['favourites', 'Favourites', visited('favourites').length] as const,
  ];
  const tabs = all.filter((t): t is Tab => !!t && !!t[2]);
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
            {tabs.map(([k, text]) => (
              <a key={k} className="chip" href={`/places/${k}`} aria-current={k === tab ? 'page' : undefined}>
                {(k in KINDS || k === 'favourites') && <Icon name={k === 'favourites' ? 'star' : k} />}
                {text}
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
        <Countries />
      ) : tab ? (
        <OfKind key={tab} kind={tab as Kind} />
      ) : (
        none
      ),
  };
}
