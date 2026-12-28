/* What a visitor without an account sees at "/". The pictures come from tests/e2e/_shots.mjs, with a made-up trip. */
import { useRef, useState, type FormEvent } from 'react';
import { Globe } from '../components/Globe';
import { Icon } from '../components/Icon';
import { Mark } from '../components/Logo';
import { DEMO, routesOf, wide } from '../lib/demo';
import { picked, setPicked } from '../lib/picked';
import { state } from '../lib/state';
import { countryName } from '../lib/trips';
import type { Page } from './types';

const place = {
  radius: (w: number, h: number) =>
    wide(w) ? Math.min(Math.max(h * 0.74, Math.min(w * 0.46, h * 0.8)), w * 0.81 - 460) : Math.min(w * 0.78, h * 0.4),
  center: (w: number, h: number): [number, number] => (wide(w) ? [w * 0.81, h * 0.66] : [w * 0.62, h * 0.8]),
};

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
function find(text: string) {
  const all = Object.entries(state.countries).map(([id, name]) => [id, plain(name)]);
  const q = plain(text);
  return (all.find(([, n]) => n === q) ||
    all.find(([, n]) => n.startsWith(q)) ||
    all.find(([, n]) => n.includes(q)))?.[0];
}

/** Lines through the countries in order; the newest draws itself. */
function useRoutes(list: string[], most = Infinity) {
  const drawn = useRef(new Map<string, number>());
  const [first] = useState(() => new Set(routesOf(list).map(r => r.from + r.to)));
  return routesOf(list)
    .slice(-most)
    .map(r => {
      const key = r.from + r.to;
      if (first.has(key)) return r;
      if (!drawn.current.has(key)) drawn.current.set(key, performance.now());
      return { ...r, at: drawn.current.get(key) };
    });
}

function Hero() {
  const [mine, setMine] = useState(picked);
  const [text, setText] = useState('');
  const [unknown, setUnknown] = useState('');
  const globe = useRef<{ turn: (id: string) => void }>(null);
  const shown = mine.length ? mine : DEMO;
  const routes = useRoutes(shown, mine.length ? undefined : 3);
  function pick(id: string) {
    const next = mine.includes(id) ? mine.filter(x => x !== id) : [...mine, id];
    setMine(next);
    setPicked(next);
    setUnknown('');
  }
  function type(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const id = find(text);
    if (!id) return setUnknown(`No country is called “${text.trim()}”.`);
    if (!mine.includes(id)) pick(id);
    setUnknown('');
    setText('');
    globe.current?.turn(id);
  }
  const names = mine.map(countryName);
  const n = mine.length;
  return (
    <section className="hero">
      <Globe
        ref={globe}
        label="A globe. Press the countries you have been to, or type them."
        been={shown}
        routes={routes}
        rotate={[innerWidth < 1000 ? -8 : 2, -34]}
        press={pick}
        {...place}
      />
      <div className="ask">
        <h1>Where have you been?</h1>
        <form onSubmit={type}>
          <label className="sr-only" htmlFor="country">
            Country
          </label>
          <input
            id="country"
            className="field"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={60}
            placeholder="Press a country, or type one"
            value={text}
            onChange={e => setText(e.target.value)}
          />
          <p className={unknown ? 'bad' : 'muted'} role="status">
            {unknown || (n > 5 ? `${names.slice(-4).reverse().join(', ')} and ${n - 4} more` : names.join(', '))}
          </p>
        </form>
        <a className="btn" href="/signup">
          {n ? (n === 1 ? 'Keep this country' : `Keep these ${n} countries`) : 'Create a free account'}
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
          <p className="muted">Other people can't see your trips.</p>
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
