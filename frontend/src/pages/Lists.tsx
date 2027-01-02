/* Trips, one country, one region. */
import { useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { ScopePicker, YearPicker } from '../components/Pickers';
import { TripRows, TripsByYear } from '../components/TripRows';
import { range, uniq } from '../lib/format';
import { map } from '../lib/map';
import { search } from '../lib/search';
import { state } from '../lib/state';
import { ahead, countryName, isLocal, listing, regionName, regionVisits, shown, visits } from '../lib/trips';
import type { Trip } from '../lib/types';
import type { Page } from './types';

let asked = ''; // kept while the page is open, so coming back from a trip shows the same list

/** The trips by year, or what the search finds in all of them. */
function Trips({ trips }: { trips: Trip[] }) {
  const [text, setText] = useState(asked);
  const field = useRef<HTMLInputElement>(null);
  const change = (next: string) => setText((asked = next));
  const found = text.trim() ? search(text) : null;
  return (
    <>
      {state.trips!.length > 0 && (
        <div className="lookup">
          <Icon name="search" />
          <input
            ref={field}
            className="field"
            aria-label="Search your trips and ideas"
            placeholder="Place, person or a word from your notes"
            autoComplete="off"
            enterKeyHint="search"
            value={text}
            onChange={e => change(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') change('');
              if (e.key === 'Enter') field.current!.blur(); // puts the keyboard of a phone away
            }}
          />
          {text && (
            <button
              type="button"
              aria-label="Clear the search"
              onClick={() => {
                change('');
                field.current!.focus();
              }}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
      )}
      {found ? (
        <section className="found">
          <p className="muted" role="status">
            {found.length
              ? `${found.length} found in all your trips and ideas`
              : 'Nothing found in your trips and ideas'}
          </p>
          <ul className="rows">
            {found.map(({ trip: t, why, href }) => (
              <li key={t.id}>
                <span className="what">
                  <a href={href}>{t.name}</a>
                  <small>{why || listing(t)}</small>
                </span>
                <span className="when">
                  {t.idea ? 'Idea' : range(t.start, t.end) || 'No date'}
                  {!t.idea && ahead(t) && <small className="soon">Planned</small>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : trips.length ? (
        <TripsByYear trips={trips} />
      ) : (
        <p className="muted">No trips yet.</p>
      )}
    </>
  );
}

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
    body: <Trips trips={list} />,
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
