/* The first page: the map, and beside it what comes next, the latest trips and the ideas. */
import { NoIdeas } from '../components/IdeaList';
import { IdeaRows } from '../components/IdeaRows';
import { ScopePicker, YearPicker } from '../components/Pickers';
import { TripRows } from '../components/TripRows';
import { range } from '../lib/format';
import { countdown, nextTrip } from '../lib/next';
import { state } from '../lib/state';
import { homeTitle, listing, openIdeas, real, shown } from '../lib/trips';
import type { Trip } from '../lib/types';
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

function Trips() {
  const next = state.year ? undefined : nextTrip();
  const all = shown();
  const list = all.filter(t => t !== next);
  return (
    <>
      {next && <Next trip={next} />}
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
  const ideas = openIdeas();
  return (
    <section>
      <div className="row">
        <h2>Ideas</h2>
        <a className="link" href="/new-idea">
          Add an idea
        </a>
      </div>
      {ideas.length ? <IdeaRows ideas={ideas.slice(0, 4)} /> : <NoIdeas />}
      {ideas.length > 4 && (
        <a className="link" href="/ideas">
          See all {ideas.length} ideas
        </a>
      )}
    </section>
  );
}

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
      <p className="muted">You can also press a country on the map.</p>
    </div>
  ),
  body: <Ideas />,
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
        <Trips />
        <Ideas />
      </>
    ),
  };
}
