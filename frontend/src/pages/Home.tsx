import { IdeaList, NoIdeas } from '../components/IdeaList';
import { ScopePicker, YearPicker } from '../components/Pickers';
import { TripTable } from '../components/TripTable';
import { state } from '../lib/state';
import { homeTitle, openIdeas, shown } from '../lib/trips';
import type { Page } from './types';

export function homePage(): Page {
  if (!state.trips!.length)
    return {
      top: (
        <>
          <h1>Where have you been?</h1>
          <p className="lead">
            Add a trip and its countries light up on the map. If you only remember the year, that is enough.
          </p>
          <p className="text">
            <a className="btn" href="/new">
              Add your first trip
            </a>
          </p>
        </>
      ),
      map: true,
    };
  const list = shown();
  return {
    map: true,
    top: (
      <div className="row">
        <h1>{`${homeTitle()}${state.year ? ` in ${state.year}` : ''}`}</h1>
        <ScopePicker />
      </div>
    ),
    body: (
      <>
        <section>
          <div className="row">
            <h2>Trips</h2>
            <div className="row">
              <a className="link" href="/new-day">
                Add a day trip
              </a>
              <YearPicker />
            </div>
          </div>
          {list.length ? <TripTable trips={list.slice(0, 5)} /> : <p className="muted">No trips yet.</p>}
          {list.length > 5 && (
            <a className="link" href="/trips">
              See all {list.length} trips
            </a>
          )}
        </section>
        <section>
          <div className="row">
            <h2>Ideas for next time</h2>
            <a className="link" href="/new-idea">
              Add an idea
            </a>
          </div>
          {openIdeas().length ? <IdeaList ideas={openIdeas().slice(0, 3)} /> : <NoIdeas />}
          {openIdeas().length > 3 && (
            <a className="link" href="/ideas">
              See all {openIdeas().length} ideas
            </a>
          )}
        </section>
      </>
    ),
  };
}
