/* A trip as someone with its link sees it: read only, for people who may never have seen this app. */
import { useEffect } from 'react';
import { Icon } from '../components/Icon';
import { gently } from '../lib/dom';
import { addDays, brief, nice, plural, range, today, uniq } from '../lib/format';
import { placed } from '../lib/planner/data';
import {
  ahead,
  askAgain,
  daysOf,
  follow,
  onMap,
  pointsOf,
  shared,
  showOnMap,
  stopKey,
  titleOf,
  type Day,
  type Entry,
  type SharedTrip,
} from '../lib/shared';
import { state } from '../lib/state';
import { countryName, days as lengthOf, stopName, WAYS } from '../lib/trips';
import type { Point, TripFields } from '../lib/types';
import { WAY } from './plan/ways';
import type { Page } from './types';

/** Follows the link while the page is open, and keeps the page out of search engines. */
function Live({ token }: { token: string }) {
  useEffect(() => {
    const robots = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex, nofollow' });
    document.head.append(robots);
    const stop = follow(token);
    return () => {
      stop();
      robots.remove();
    };
  }, [token]);
  return null;
}

const Retry = ({ look }: { look: string }) => (
  <button type="button" className={look} onClick={() => void askAgain()}>
    Try again
  </button>
);

function Top({ trip: t, days }: { trip: SharedTrip; days: Day[] }) {
  const n = lengthOf(t as unknown as TripFields);
  const now = today();
  const time = new Date(shared.at).toLocaleTimeString('en-GB', { timeStyle: 'short' });
  return (
    <>
      <h1>{t.name}</h1>
      <p className="lead">{[range(t.start, t.end), n && plural(n, 'day')].filter(Boolean).join(', ')}</p>
      {days.length > 0 && t.stops.length > 0 && (
        <p className="shared-places">{uniq(t.stops.map(stopName)).join(', ')}</p>
      )}
      <p className="live muted" role="status">
        {shared.trouble ? `Not updating now. This is the trip at ${time}.` : 'Changes show up here by themselves.'}
        {shared.trouble && <Retry look="link" />}
      </p>
      {days.length > 1 && days.some(d => d.day === now) && (
        <button
          type="button"
          className="pill"
          onClick={() => document.getElementById(`day-${now}`)?.scrollIntoView({ block: 'start', behavior: gently() })}
        >
          <Icon name="calendar" />
          Go to today
        </button>
      )}
    </>
  );
}

function about(e: Entry) {
  if (e.type === 'item') return e.x.area;
  if (e.type === 'bed') return ['Sleep here', e.x.place !== e.x.name && e.x.place].filter(Boolean).join(', ');
  const { way, number, leaves_on, arrives_on, arrives_at } = e.x;
  const later = arrives_on && arrives_on > leaves_on;
  const when = later ? (arrives_on === addDays(leaves_on, 1) ? ' the next day' : ` on ${brief(arrives_on)}`) : '';
  return [
    [WAY[way][0], number].filter(Boolean).join(' '),
    (arrives_at || later) && `arrives${arrives_at ? ` ${arrives_at}` : ''}${when}`,
  ]
    .filter(Boolean)
    .join(', ');
}

function Row({ entry: e }: { entry: Entry }) {
  const points = pointsOf(e);
  const small = about(e);
  const inside = (
    <>
      <span className="badge">
        <Icon name={e.type === 'item' ? e.x.kind : e.type === 'bed' ? 'stay' : e.x.way} />
      </span>
      <span className="words">
        <b>{titleOf(e)}</b>
        {small && <small>{small}</small>}
      </span>
      {e.at && <span className="at">{e.at}</span>}
    </>
  );
  return (
    <li id={e.key} data-row className={e.type === 'bed' ? 'bed-row' : undefined}>
      {points.length ? (
        <button type="button" className="head" onClick={() => showOnMap(points)}>
          {inside}
        </button>
      ) : (
        <div className="head">{inside}</div>
      )}
    </li>
  );
}

const Days = ({ days, plan }: { days: Day[]; plan: boolean }) =>
  days.map(({ day, list }) => (
    <section key={day} className="shared-day" id={`day-${day}`}>
      <h2>
        {nice(day)}
        {day === today() && <span className="now">Today</span>}
      </h2>
      {plan && !list.some(e => e.type !== 'bed') && <p className="muted">Nothing planned yet</p>}
      <ol className="plan">
        {list.map(e => (
          <Row key={e.key} entry={e} />
        ))}
      </ol>
    </section>
  ));

/** A trip without a plan by day: its places in order. */
const Route = ({ trip: t }: { trip: SharedTrip }) => (
  <section>
    {!t.stops.length && <p className="muted">There are no places in this trip yet.</p>}
    <ol className="route">
      {t.stops.map((s, i) => (
        <li key={i} id={stopKey(i)} data-row>
          <span className="badge">
            <Icon name={s.city ? s.kind : 'other'} />
          </span>
          <h2 className="h3">
            <button type="button" onClick={() => showOnMap(placed(s) ? [s as Point] : [], s.country)}>
              {stopName(s)}
            </button>
          </h2>
          {s.city && (
            <p className="muted">
              {uniq([s.area, countryName(s.country)])
                .filter(Boolean)
                .join(', ')}
            </p>
          )}
          {(s.arrived || s.left) && <p>{range(s.arrived, s.left, true)}</p>}
          {s.arrived_by && <p className="muted">{`Got here: ${WAYS[s.arrived_by].toLowerCase()}`}</p>}
        </li>
      ))}
    </ol>
  </section>
);

const End = () => (
  <footer className="shared-end muted">
    <p>
      Made with Travel, for remembering trips and planning the next one. <a href="/">Try it</a>
    </p>
  </footer>
);

export function sharedPage(): Page {
  const token = String(state.view.id ?? '');
  // Until the page follows this link, what is there belongs to another one.
  const trip = shared.token === token ? shared.trip : undefined;
  const live = <Live key="live" token={token} />;
  if (trip) {
    const days = daysOf(trip);
    const map = onMap(trip);
    return {
      map,
      split: map,
      top: (
        <>
          {live}
          <Top trip={trip} days={days} />
        </>
      ),
      body: (
        <>
          {days.length ? <Days days={days} plan={ahead(trip)} /> : <Route trip={trip} />}
          <End />
        </>
      ),
    };
  }
  return {
    top: (
      <>
        {live}
        {trip === null ? (
          <>
            <h1>This link doesn't work</h1>
            <p className="lead">It was turned off, or part of it is missing. Ask whoever sent it for a new one.</p>
          </>
        ) : shared.trouble ? (
          <>
            <h1>Can't open the trip now</h1>
            <p className="lead">The database didn't answer. The link itself may be fine.</p>
            <Retry look="btn" />
          </>
        ) : (
          <h1 className="loading">Opening the trip</h1>
        )}
      </>
    ),
    body: trip === null && <End />,
  };
}
