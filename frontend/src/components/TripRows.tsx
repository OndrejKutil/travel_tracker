/* Trips as rows: what and where on the left, when on the right. */
import { plural, range, uniq } from '../lib/format';
import { countdown, planned } from '../lib/next';
import { state } from '../lib/state';
import { ahead, days, listing } from '../lib/trips';
import type { Trip } from '../lib/types';
import { Stars } from './Stars';

interface Props {
  trips: Trip[];
  /** With the people, the rating and the length, where there is room. */
  roomy?: boolean;
  /** The year stands above the rows. */
  noYear?: boolean;
}

export function TripRows({ trips, roomy, noYear }: Props) {
  return (
    <ul className={roomy ? 'rows roomy' : 'rows'}>
      {trips.map(t => {
        const n = days(t);
        return (
          <li key={t.id}>
            <span className="what">
              <a href={`/trip/${t.id}`}>{t.name}</a>
              <small>{listing(t)}</small>
            </span>
            {roomy && (
              <span className="who">
                {!!t.rating && <Stars n={t.rating} />}
                {t.people?.length > 0 && <small>With {t.people.join(', ')}</small>}
              </span>
            )}
            <span className="when">
              {range(t.start, t.end, noYear) || 'No date'}
              {ahead(t) ? (
                <small className="soon">{countdown(t) || 'Planned'}</small>
              ) : (
                roomy && !!n && <small>{plural(n, 'day')}</small>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const NO_DATE = 'No date';

/** Planned trips first, the soonest on top, then year by year. */
export function TripsByYear({ trips }: { trips: Trip[] }) {
  const soon = planned().filter(t => trips.includes(t));
  const been = trips.filter(t => !soon.includes(t));
  const yearOf = (t: Trip) => state.year || (t.start || t.end)?.slice(0, 4) || NO_DATE;
  const groups: [string, Trip[]][] = uniq(been.map(yearOf)).map(y => [y, been.filter(t => yearOf(t) === y)]);
  if (soon.length) groups.unshift(['Planned', soon]);
  return groups.map(([name, list]) => (
    <section key={name} className="year">
      <h2>{name}</h2>
      <TripRows trips={list} roomy noYear={name !== 'Planned' && name !== NO_DATE} />
    </section>
  ));
}
