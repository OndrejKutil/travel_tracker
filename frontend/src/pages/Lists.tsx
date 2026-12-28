/* Trips, one country, one region. */
import { Icon } from '../components/Icon';
import { ScopePicker, YearPicker } from '../components/Pickers';
import { TripRows, TripsByYear } from '../components/TripRows';
import { uniq } from '../lib/format';
import { map } from '../lib/map';
import { state } from '../lib/state';
import { countryName, isLocal, regionName, regionVisits, shown, visits } from '../lib/trips';
import type { Trip } from '../lib/types';
import type { Page } from './types';

export function tripsPage(): Page {
  const list = shown();
  return {
    top: (
      <div className="row">
        <h1>Trips</h1>
        <div className="row">
          <ScopePicker />
          <YearPicker />
        </div>
      </div>
    ),
    body: list.length ? <TripsByYear trips={list} /> : <p className="muted">No trips yet.</p>,
  };
}

function placePage(back: [href: string, text: string], title: string, names: string, trips: Trip[]): Page {
  const { year } = state;
  return {
    top: (
      <>
        <a className="link back" href={back[0]}>
          <Icon name="left" />
          {back[1]}
        </a>
        <h1>{title}</h1>
        <p className="lead">{trips.length ? names || 'No places noted' : `No trips there in ${year}.`}</p>
        <div className="pickers">
          <YearPicker />
        </div>
      </>
    ),
    map: true,
    stage: 'after',
    body: trips.length > 0 && (
      <section>
        <h2>{year ? `Trips in ${year}` : 'Trips'}</h2>
        <TripRows trips={trips} />
      </section>
    ),
  };
}

export function countryPage(): Page {
  const code = state.view.id as string;
  const list = visits(code);
  const names = uniq(
    list
      .flatMap(t => t.stops)
      .filter(s => s.country === code && s.city)
      .map(s => s.city),
  );
  return placePage(['/places', 'All countries'], countryName(code), names.join(', '), list);
}

export function regionPage(): Page {
  const id = state.view.id as string;
  if (!map.regions().length) return { top: <h1 className="loading">Loading the regions</h1> };
  const list = regionVisits(id);
  const names = uniq(
    list
      .flatMap(t => t.stops)
      .filter(s => s.city && isLocal(s) && map.region(s) === id)
      .map(s => s.city),
  );
  return placePage(['/places/regions', 'All regions'], regionName(id), names.join(', '), list);
}
