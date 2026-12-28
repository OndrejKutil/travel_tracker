/* What a visitor without an account sees at "/". The trip is made up. */
import { Globe } from '../components/Globe';
import { Icon } from '../components/Icon';
import { Mark } from '../components/Logo';
import { DEMO, routesOf, wide } from '../lib/demo';
import type { Page } from './types';

const ROUTES = routesOf(DEMO).slice(-3);
const place = {
  radius: (w: number, h: number) =>
    wide(w) ? Math.min(Math.max(h * 0.74, Math.min(w * 0.46, h * 0.8)), w * 0.81 - 460) : Math.min(w * 0.78, h * 0.4),
  center: (w: number, h: number): [number, number] => (wide(w) ? [w * 0.81, h * 0.66] : [w * 0.62, h * 0.8]),
};

function Hero() {
  return (
    <section className="hero">
      <Globe
        label="A globe with a few countries coloured in and lines between them"
        been={DEMO}
        routes={ROUTES}
        rotate={[innerWidth < 1000 ? -8 : 2, -34]}
        {...place}
      />
      <div className="ask">
        <h1>Every trip on one map</h1>
        <p>Keep the ones you took. Plan the next one day by day.</p>
        <a className="btn" href="/signup">
          Create a free account
        </a>
      </div>
    </section>
  );
}

const DAYS: { day: string; no: number; where: string; stops: [at: string, name: string, note: string][] }[] = [
  {
    day: 'Sun',
    no: 18,
    where: 'Naples',
    stops: [
      ['10:00', 'Archaeological Museum', 'Buy tickets ahead'],
      ['12:30', 'Sansevero Chapel', '0.6 km away'],
      ['14:00', 'Spanish Quarter', 'Lunch, 1.0 km away'],
    ],
  },
  {
    day: 'Mon',
    no: 19,
    where: 'The volcano',
    stops: [
      ['09:00', 'Vesuvius', '1,281 m'],
      ['13:30', 'Pompeii', '9.4 km away'],
    ],
  },
  {
    day: 'Tue',
    no: 20,
    where: 'To the coast',
    stops: [
      ['09:10', 'Naples to Sorrento', 'Train, arrives 10:20'],
      ['12:00', 'Sorrento to Positano', 'Bus'],
    ],
  },
];

const Planner = () => (
  <section className="show-plan">
    <h2>Plan the next one, day by day</h2>
    <div>
      {DAYS.map(d => (
        <div key={d.no}>
          <h3>
            {d.day} {d.no}
            <span>{d.where}</span>
          </h3>
          <ol>
            {d.stops.map(([at, name, note]) => (
              <li key={name}>
                <span>{at}</span>
                <p>
                  <b>{name}</b>
                  <small>{note}</small>
                </p>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  </section>
);

const Claude = () => (
  <section className="show-claude">
    <h2>Or tell Claude</h2>
    <div>
      <p className="said">Add last weekend: two days in Vienna with Anna.</p>
      <div className="answer">
        <span>
          <Icon name="check" />
        </span>
        <p>
          <b>Vienna</b>
          <small>19 to 20 December, with Anna</small>
        </p>
      </div>
      <a className="link" href="/claude">
        How to connect Claude
      </a>
    </div>
  </section>
);

export function landingPage(): Page {
  return {
    bare: true,
    top: <Hero />,
    body: (
      <div className="landing">
        <Planner />
        <Claude />
        <section className="last">
          <Mark size={96} />
          <h2>Start with the last trip you remember</h2>
          <a className="btn" href="/signup">
            Create a free account
          </a>
          <p className="muted">Nobody else sees your trips unless you share one.</p>
        </section>
        <footer>
          <div>
            <span>Maps: OpenStreetMap, OpenMapTiles, OpenFreeMap</span>
            <a href="https://github.com/OndrejKutil/travel_tracker">Source code</a>
            <a href="/licenses.txt">Licences</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
          </div>
        </footer>
      </div>
    ),
  };
}
