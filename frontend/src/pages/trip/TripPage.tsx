import { go } from '../../lib/address';
import { greatest, pairs, sum } from 'd3-array';
import { Fragment, type ReactNode } from 'react';
import { Decision } from '../../components/IdeaList';
import { Icon } from '../../components/Icon';
import { ShareButton } from '../../components/ShareButton';
import { Stars } from '../../components/Stars';
import { gently } from '../../lib/dom';
import { far, km, metres, money, plural, range } from '../../lib/format';
import { ideaWhen } from '../../lib/ideas';
import { map } from '../../lib/map';
import { planner } from '../../lib/planner/screen';
import { state } from '../../lib/state';
import { ahead, days, ideas, real, shown, stopName, WAYS, whenOf, where } from '../../lib/trips';
import type { Point, Stop, Trip } from '../../lib/types';
import { Tray } from '../plan/Tray';
import { planPage } from '../plan/PlanPage';
import type { Page } from '../types';
import { StartPlanning } from './StartPlanning';
import { WeatherLine } from './WeatherLine';

type Placed = Stop & Point;

function facts(t: Trip): [string, ReactNode][] {
  const n = days(t);
  const home = state.home;
  const placed = t.stops.filter((s): s is Placed => s.lat != null);
  const total = sum(pairs(placed), ([a, b]) => km(a, b));
  const away = home ? greatest(placed, s => km(home, s)) : undefined;
  const top = greatest(
    t.stops.filter(s => s.elevation != null),
    s => s.elevation!,
  );
  const when = [
    ahead(t) && 'Planned',
    (t.idea ? ideaWhen(t) : whenOf(t)) || (t.idea ? 'No date yet' : 'No date'),
    n && plural(n, 'day'),
  ];
  const all: [string, ReactNode][] = [
    ['When', when.filter(Boolean).join(', ')],
    ['Length', t.idea && t.length_days && plural(t.length_days, 'day')],
    ['Rating', t.rating ? <Stars n={t.rating} /> : null],
    ['With', t.people?.join(', ')],
    [
      t.idea ? 'Budget' : 'Cost',
      t.cost != null &&
        `${money(t.cost, t.currency)}${n && n > 1 ? `, about ${money(Math.round(t.cost / n), t.currency)} a day` : ''}`,
    ],
    ['Distance', total >= 1 && `About ${far(total)} between places`],
    ['Farthest from home', away && km(home, away) >= 1 && `${stopName(away)}, ${far(km(home, away))}`],
    ['Highest point', top && `${stopName(top)}, ${metres(top.elevation!)}`],
  ];
  return all.filter(f => f[1]);
}

function show(s: Stop) {
  map.focus(
    s.lat != null
      ? { points: [s as Placed], most: s.kind === 'city' ? 11 : 13 }
      : { countries: [s.country], points: [], most: 8 },
  );
  if (s.lat != null) map.spot(s);
  const stage = document.getElementById('stage')!;
  if (stage.getBoundingClientRect().bottom < 260) stage.scrollIntoView({ block: 'start', behavior: gently() });
}

function Route({ trip: t }: { trip: Trip }) {
  if (!t.stops.length)
    return (
      <section>
        <p className="muted">No places yet, so it is not on the map.</p>
        <a className="link" href={`/edit/${t.id}`}>
          Add places
        </a>
      </section>
    );
  return (
    <ol className="route" style={{ marginTop: 16 }}>
      {t.stops.map((s, j) => {
        const next = t.stops[j + 1];
        const away = next ? km(s, next) : 0;
        return (
          <li key={s.id ?? j}>
            <span className="badge">
              <Icon name={s.city ? s.kind : 'other'} />
            </span>
            <h2 className="h3">
              <button onClick={() => show(s)}>{stopName(s)}</button>
              {s.favourite && <Icon name="star" />}
            </h2>
            <p className="muted">{[s.elevation != null && metres(s.elevation), where(s)].filter(Boolean).join(', ')}</p>
            {(s.arrived || s.left) && <p>{range(s.arrived, s.left, true)}</p>}
            {!t.idea && <WeatherLine trip={t} index={j} />}
            {s.notes && <p className="text">{s.notes}</p>}
            {j === 0 && s.arrived_by && <p className="muted">{`Got here: ${WAYS[s.arrived_by].toLowerCase()}`}</p>}
            {next && (next.arrived_by || away >= 1) && (
              <p className="muted" style={{ marginTop: 14 }}>
                {[next.arrived_by && WAYS[next.arrived_by], away >= 1 && far(away)].filter(Boolean).join(', ')}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function tripPage(): Page {
  const t = state.trips!.find(x => x.id === state.view.id)!;
  if (planner.on(t)) return planPage(t);
  const list = t.idea ? ideas() : shown().includes(t) ? shown() : real();
  const i = list.indexOf(t);
  const before = list[i + 1];
  const after = list[i - 1];
  const fromPlan = planner.visited(t);
  return {
    split: true,
    map: true,
    top: (
      <>
        <a className="link back" href={t.idea ? '/ideas' : '/trips'}>
          <Icon name="left" />
          {t.idea ? 'All ideas' : 'All trips'}
        </a>
        <h1>{t.name}</h1>
        <dl className="facts">
          {facts(t).map(([k, v]) => (
            <Fragment key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </Fragment>
          ))}
        </dl>
        {t.notes && <p className="text">{t.notes}</p>}
        {t.idea && (
          <div style={{ marginTop: 18 }}>
            <Decision trip={t} />
          </div>
        )}
        {t.idea && <StartPlanning key={t.id} trip={t} />}
        <div className="row" style={{ justifyContent: 'flex-start', gap: 8, marginTop: 14 }}>
          <a className="pill" href={`/edit/${t.id}`}>
            <Icon name="edit" />
            {t.idea ? 'Edit idea' : 'Edit trip'}
          </a>
          {!t.idea && (
            <a className="pill" href={`/trip/${t.id}/diary`}>
              <Icon name="book" />
              Diary
            </a>
          )}
          {!t.idea && <ShareButton trip={t} />}
          {!t.idea && planner.has(t) && (
            <a className="pill" href={`/trip/${t.id}/day`}>
              <Icon name="calendar" />
              Open the plan
            </a>
          )}
          {fromPlan.length > 0 && (
            <button
              type="button"
              className="link"
              onClick={() => {
                state.waiting = fromPlan;
                go(`/edit/${t.id}`);
              }}
            >
              Add {plural(fromPlan.length, 'place')} from the plan
            </button>
          )}
        </div>
      </>
    ),
    body: (
      <>
        <Route trip={t} />
        {t.idea && <Tray trip={t} day={null} idea />}
        {(before || after) && (
          <nav className="row" aria-label="Other trips">
            {before ? <a className="link" href={`/trip/${before.id}`}>{`Previous: ${before.name}`}</a> : <span />}
            {after && <a className="link" href={`/trip/${after.id}`}>{`Next: ${after.name}`}</a>}
          </nav>
        )}
      </>
    ),
  };
}
