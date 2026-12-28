import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon';
import { ShareButton } from '../../components/ShareButton';
import { server } from '../../lib/api';
import { daysOff, plural, range } from '../../lib/format';
import { around, daysOf, missing, nags, placed } from '../../lib/planner/data';
import { href, type Sub } from '../../lib/planner/screen';
import { state } from '../../lib/state';
import type { Trip } from '../../lib/types';

export function PlanTop({ trip: t, sub }: { trip: Trip; sub: Sub }) {
  const days = daysOf(t);
  const off = state.home?.country === 'CZ' && days.length ? daysOff(days) : 0;
  const lack = missing(t);
  const nag = nags(t) && lack.length;
  const link = (to: string, text: string, current: boolean, extra?: React.ReactNode) => (
    <a href={href(t, to)} aria-current={current ? 'page' : undefined}>
      {text}
      {extra}
    </a>
  );
  const facts = [
    range(t.start, t.end),
    days.length && plural(days.length, 'day'),
    off && `${plural(off, 'day')} off work`,
    t.people?.length && `with ${t.people.join(', ')}`,
  ];
  return (
    <>
      <a className="link back" href="/trips">
        <Icon name="left" />
        All trips
      </a>
      <div className="row plan-title">
        <h1>{t.name}</h1>
        <div className="row left">
          <ShareButton trip={t} />
          <a className="pill" href={`/edit/${t.id}`}>
            <Icon name="edit" />
            Edit trip
          </a>
        </div>
      </div>
      <p className="muted">{facts.filter(Boolean).join(', ') || 'No dates yet'}</p>
      {t.notes && <p className="text">{t.notes}</p>}
      <nav className="tabs" aria-label="This trip">
        {link('days', 'Days', sub !== 'bookings')}
        {link(
          'bookings',
          'Bookings',
          sub === 'bookings',
          nag ? <span className="flag">{lack.length} missing</span> : null,
        )}
      </nav>
      <nav className="bottom" aria-label="This trip, short">
        {link('day', 'Days', sub === 'day')}
        {link('all', 'All days', sub === 'all')}
        {link(
          'bookings',
          'Bookings',
          sub === 'bookings',
          nag ? <span className="dot" role="img" aria-label={`${lack.length} missing`} /> : null,
        )}
      </nav>
    </>
  );
}

interface Usual {
  low: number;
  high: number;
  dry: number;
}
const answers = new Map<string, Promise<Usual | null>>();

/** What the weather is normally like there at that time of year. */
function UsualWeather({ trip, day }: { trip: Trip; day: string | null }) {
  const p = around(trip, day);
  const url = day && placed(p) ? `/api/usual?lat=${p.lat.toFixed(1)}&lon=${p.lon.toFixed(1)}&day=${day}` : null;
  const [usual, setUsual] = useState<Usual | null>(null);
  useEffect(() => {
    let live = true;
    setUsual(null);
    if (url) {
      if (!answers.has(url)) answers.set(url, server<Usual | null>(url));
      answers
        .get(url)!
        .then(w => live && setUsual(w))
        .catch(() => answers.delete(url));
    }
    return () => {
      live = false;
    };
  }, [url]);
  return (
    <span className="muted usual">
      {usual && `Usually ${usual.low} to ${usual.high} °C, ${usual.dry} dry days in 10`}
    </span>
  );
}

/** The switch between one day and all of them. */
export function ViewBar({ trip, on, day }: { trip: Trip; on: 'day' | 'all'; day: string | null }) {
  return (
    <div className="row viewbar">
      <div className="seg scope two" role="group" aria-label="How many days to show">
        {(
          [
            ['day', 'One day'],
            ['all', 'All days'],
          ] as const
        ).map(([k, text]) => (
          <a key={k} href={href(trip, k)} aria-current={k === on ? 'page' : undefined}>
            {text}
          </a>
        ))}
      </div>
      {on === 'day' && <UsualWeather trip={trip} day={day} />}
    </div>
  );
}
