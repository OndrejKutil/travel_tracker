/* What a visitor without an account sees at "/". The pictures come from tests/e2e/_shots.mjs, with a made-up trip. */
import { useState } from 'react';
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

type DayStop = [name: string, note: string, at: string];
const DAYS: { name: string; no: number; map: string; stops: DayStop[] }[] = [
  {
    name: 'Sun',
    no: 18,
    map: 'A map of Naples with a route through three places',
    stops: [
      ['Archaeological Museum', 'Buy tickets ahead', '10:00'],
      ['Sansevero Chapel', '0.6 km away', '12:30'],
      ['Spanish Quarter', 'Lunch, 1.0 km away', '14:00'],
    ],
  },
  {
    name: 'Mon',
    no: 19,
    map: 'A map of the bay with a route from Vesuvius to Pompeii',
    stops: [
      ['Vesuvius', '1,281 m', '09:00'],
      ['Pompeii', '9.4 km away', '13:30'],
    ],
  },
  {
    name: 'Tue',
    no: 20,
    map: 'A map of the coast with a route from Sorrento to Positano',
    stops: [
      ['Naples to Sorrento', 'Train, arrives 10:20', '09:10'],
      ['Sorrento to Positano', 'Bus', '12:00'],
    ],
  },
];

function Planner() {
  const [day, setDay] = useState(DAYS[0]);
  return (
    <section className="show-plan">
      <div>
        <h2>Plan the next one, day by day</h2>
        <div className="show-days" role="group" aria-label="Day">
          {DAYS.map(d => (
            <button key={d.no} type="button" aria-pressed={d === day} onClick={() => setDay(d)}>
              {d.name} <b>{d.no}</b>
            </button>
          ))}
        </div>
        <ol>
          {day.stops.map(([name, note, at], i) => (
            <li key={name}>
              <span className="no">{i + 1}</span>
              <span>
                <b>{name}</b>
                <small>{note}</small>
              </span>
              <span>{at}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="show-map">
        {/* All three lie on each other, so changing the day does not wait for a picture. */}
        {DAYS.map(d => (
          <img
            key={d.no}
            className={d === day ? 'on' : undefined}
            aria-hidden={d !== day}
            src={`/landing/day${d.no}.webp`}
            alt={d.map}
            width={1188}
            height={1080}
            loading="lazy"
          />
        ))}
      </div>
    </section>
  );
}

const Claude = () => (
  <section className="show-claude">
    <div>
      <h2>Or tell Claude</h2>
      <a className="link" href="/claude">
        How to connect Claude
      </a>
    </div>
    <div className="chat">
      <p className="said">Add last weekend: two days in Vienna with Anna.</p>
      <div className="answer">
        <p>Added.</p>
        <p className="made">
          <Icon name="check" />
          <span>
            <b>Vienna</b>
            <small>19 to 20 December, with Anna</small>
          </span>
        </p>
      </div>
      <p className="said">Plan Wednesday in Positano. A hike first, then the beach.</p>
      <div className="answer">
        <p>Wednesday 21 April is ready. The hike starts early, before the heat.</p>
        <ol>
          <li>
            <span>08:00</span>
            <b>Path of the Gods</b>
          </li>
          <li>
            <span>14:00</span>
            <b>Fornillo Beach</b>
          </li>
          <li>
            <span>19:30</span>
            <b>Dinner by the water</b>
          </li>
        </ol>
      </div>
      <p className="said">What do I still have to pack?</p>
      <div className="answer">
        <p>Sun cream, a swimsuit and hiking shoes. The other six things are ticked off.</p>
      </div>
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
            <span>
              Maps: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>, OpenMapTiles, OpenFreeMap
            </span>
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
