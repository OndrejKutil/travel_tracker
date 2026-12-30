import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { ShareButton } from '../../components/ShareButton';
import { WeatherCredit } from '../../components/WeatherCredit';
import { server } from '../../lib/api';
import { daysOff, nice, plural, range } from '../../lib/format';
import { around, daysOf, exact, missing, nags, placed } from '../../lib/planner/data';
import { href, type Sub } from '../../lib/planner/screen';
import { running, thisDay } from '../../lib/planner/today';
import { state } from '../../lib/state';
import type { Trip } from '../../lib/types';

interface Tab {
  to: string;
  text: string;
  icon: string;
  on: boolean;
  flag?: number | false;
}

export function PlanTop({ trip: t, sub, day }: { trip: Trip; sub: Sub; day: string | null }) {
  const days = daysOf(t);
  const off = state.home?.country === 'CZ' && days.length ? daysOff(days) : 0;
  const lack = missing(t);
  const nag = nags(t) && lack.length;
  const going = running(t);
  const over = !going && exact(t.start) && t.start < thisDay();
  const tabs: Tab[] = [
    ...(going ? [{ to: 'today', text: 'Today', icon: 'sun', on: sub === 'today' }] : []),
    { to: 'days', text: 'Days', icon: 'calendar', on: sub === 'day' || sub === 'all' },
    { to: 'bookings', text: 'Bookings', icon: 'pass', on: sub === 'bookings', flag: nag && lack.length },
    { to: 'lists', text: 'Lists', icon: 'lists', on: sub === 'lists' },
    { to: 'diary', text: 'Diary', icon: 'book', on: sub === 'diary' },
  ];
  const link = (x: Tab, inside: ReactNode) => (
    <a key={x.to} href={href(t, x.to)} aria-current={x.on ? 'page' : undefined}>
      {inside}
    </a>
  );
  const now = sub === 'today' && day;
  const facts = now
    ? [nice(now), days.length > 1 && `day ${days.indexOf(now) + 1} of ${days.length}`]
    : [
        range(t.start, t.end),
        days.length && plural(days.length, 'day'),
        off && `${plural(off, 'day')} off work`,
        t.people?.length && `with ${t.people.join(', ')}`,
      ];
  return (
    <>
      <a className="link back" href={over ? `/trip/${t.id}` : '/trips'}>
        <Icon name="left" />
        {over ? 'Back to the trip' : 'All trips'}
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
      {t.notes && !now && <p className="text">{t.notes}</p>}
      <nav className="tabs" aria-label="This trip">
        {tabs.map(x =>
          link(
            x,
            <>
              {x.text}
              {!!x.flag && <span className="flag">{x.flag} missing</span>}
            </>,
          ),
        )}
      </nav>
      <nav className="bottom" aria-label="This trip, short">
        {tabs.map(x =>
          link(
            x,
            <>
              <Icon name={x.icon} />
              {x.text}
              {!!x.flag && <span className="dot" role="img" aria-label={`${x.flag} missing`} />}
            </>,
          ),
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
      {usual && (
        <>
          Usually {usual.low} to {usual.high} °C, {usual.dry} dry days in 10 <WeatherCredit />
        </>
      )}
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
