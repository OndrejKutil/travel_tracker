/* The first page: the map, and beside it what comes next, the latest trips and the ideas. */
import { NoIdeas } from '../components/IdeaList';
import { IdeaRows } from '../components/IdeaRows';
import { ScopePicker, YearPicker } from '../components/Pickers';
import { TripRows } from '../components/TripRows';
import { BestStrip } from '../components/BestStrip';
import { holidaysIn, nextDates, sum } from '../lib/best';
import { range, uniq } from '../lib/format';
import { countdown, nextTrip } from '../lib/next';
import { state } from '../lib/state';
import { homeTitle, listing, ideas, real, shown, stopName } from '../lib/trips';
import type { Trip } from '../lib/types';
import { keptForms } from '../lib/unfinished';
import type { Page } from './types';

const Next = ({ trip }: { trip: Trip }) => (
  <section className="next">
    <h2>
      <a href={`/trip/${trip.id}`}>{trip.name}</a>
    </h2>
    <p>
      <span className="soon">{countdown(trip) || 'Planned'}</span>
      <span className="muted">{range(trip.start, trip.end)}</span>
    </p>
    <p className="muted">{listing(trip)}</p>
  </section>
);

/** The next good dates to go away, or the way to find some. */
function Best() {
  const d = nextDates();
  if (!d)
    return (
      <section>
        <div className="row">
          <h2>Best dates</h2>
          <a className="link" href="/calendar">
            Open the calendar
          </a>
        </div>
        <p className="muted">Join days off with holidays and weekends, and see when to go.</p>
      </section>
    );
  const holidays = holidaysIn(d);
  return (
    <section className="next">
      <p className="muted">Next best dates</p>
      <h2>
        <a href={`/calendar/${d.id}`}>{range(d.start, d.end, d.start.slice(0, 4) === d.end.slice(0, 4))}</a>
      </h2>
      <p>
        <span className="soon">{countdown(d)}</span>
        <span className="muted">{sum(d)}</span>
      </p>
      <BestStrip dates={d} />
      {(holidays || d.note) && <p className="muted">{holidays || d.note}</p>}
    </section>
  );
}

function Trips() {
  const next = state.year ? undefined : nextTrip();
  const all = shown();
  const list = all.filter(t => t !== next);
  return (
    <>
      {next && <Next trip={next} />}
      {!state.year && nextDates() && <Best />}
      <section>
        <div className="row">
          <h2>Trips</h2>
          <a className="link" href="/new-day">
            Add a day trip
          </a>
        </div>
        {list.length ? (
          <TripRows trips={list.slice(0, 5)} />
        ) : (
          <p className="muted">{all.length ? 'No other trips yet.' : 'No trips yet.'}</p>
        )}
        {list.length > 5 && (
          <a className="link" href="/trips">
            See all {all.length} trips
          </a>
        )}
      </section>
    </>
  );
}

function Ideas() {
  const list = ideas();
  return (
    <section>
      <div className="row">
        <h2>Ideas</h2>
        <a className="link" href="/new-idea">
          Add an idea
        </a>
      </div>
      {list.length ? <IdeaRows ideas={list.slice(0, 4)} /> : <NoIdeas />}
      {list.length > 4 && (
        <a className="link" href="/ideas">
          See all {list.length} ideas
        </a>
      )}
    </section>
  );
}

/** Trip forms that were left when the page closed. */
const Unfinished = () =>
  keptForms()
    .filter(([address]) => !address.startsWith('/edit/') || state.trips!.some(t => address === `/edit/${t.id}`))
    .map(([address, draft]) => (
      <section key={address} className="next">
        <p className="muted">{draft.idea ? 'Unfinished idea' : 'Unfinished trip'}</p>
        <h2>
          <a href={address}>{draft.name || uniq(draft.stops.map(stopName)).join(', ') || 'Without a name yet'}</a>
        </h2>
        <p className="muted">You left before saving it. Press to go on.</p>
      </section>
    ));

const welcome = (): Page => ({
  map: true,
  stage: 'after',
  top: (
    <div className="welcome">
      <h1>Where have you been?</h1>
      <p className="lead">
        Add a trip and its countries light up on the map. If you only remember the year, that is enough.
      </p>
      <a className="btn" href="/new">
        Add your first trip
      </a>
      <p>
        <a className="link" href="/new-countries">
          Tick the countries you have been to
        </a>
      </p>
      <p className="muted">You can also press a country on the map.</p>
    </div>
  ),
  body: (
    <>
      <Unfinished />
      <Ideas />
      <Best />
    </>
  ),
});

export function homePage(): Page {
  if (!real().length) return welcome();
  return {
    map: true,
    stage: 'before',
    top: (
      <>
        <h1>{`${homeTitle()}${state.year ? ` in ${state.year}` : ''}`}</h1>
        <div className="pickers">
          <ScopePicker />
          <YearPicker />
        </div>
      </>
    ),
    body: (
      <>
        <Unfinished />
        <Trips />
        <Ideas />
        {!nextDates() && <Best />}
      </>
    ),
  };
}
