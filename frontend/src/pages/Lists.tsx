/* Trips, ideas, one country, one region. */
import { IdeaList, NoIdeas } from '../components/IdeaList';
import { ScopePicker, YearPicker } from '../components/Pickers';
import { TripTable } from '../components/TripTable';
import { uniq } from '../lib/format';
import { map } from '../lib/map';
import { state } from '../lib/state';
import { countryName, ideas, isLocal, regionName, regionVisits, shown, visits, wanted } from '../lib/trips';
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
    body: list.length ? <TripTable trips={list} /> : <p className="muted">No trips yet.</p>,
  };
}

export function ideasPage(): Page {
  return {
    top: (
      <div className="row">
        <h1>Ideas</h1>
        <a className="btn" href="#new-idea">
          Add an idea
        </a>
      </div>
    ),
    map: wanted().length > 0,
    body: <section>{ideas().length ? <IdeaList ideas={ideas()} level="h2" /> : <NoIdeas />}</section>,
  };
}

function placePage(back: [href: string, text: string], title: string, lead: string, trips: Trip[]): Page {
  return {
    top: (
      <>
        <a className="link" href={back[0]}>
          {back[1]}
        </a>
        <h1>{title}</h1>
        <p className="lead">{lead}</p>
      </>
    ),
    map: true,
    body: (
      <section>
        <h2>Trips</h2>
        <TripTable trips={trips} />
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
  return placePage(['#places', 'All countries'], countryName(code), names.join(', ') || 'No places noted', list);
}

export function regionPage(): Page {
  const id = state.view.id as string;
  const list = regionVisits(id);
  const names = uniq(
    list
      .flatMap(t => t.stops)
      .filter(s => s.city && isLocal(s) && map.region(s) === id)
      .map(s => s.city),
  );
  return placePage(['#places/regions', 'All regions'], regionName(id), names.join(', '), list);
}
