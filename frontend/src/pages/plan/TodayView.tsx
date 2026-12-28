/* During a trip: what is next, the rest of the day, tonight, what is due, tomorrow and the diary. */
import { useEffect } from 'react';
import { Icon } from '../../components/Icon';
import { addDays, dow, today } from '../../lib/format';
import { beds, daysOf, entries, nags, nights, options, riding, type Entry } from '../../lib/planner/data';
import { textOf } from '../../lib/planner/diary';
import { due, keyOf } from '../../lib/planner/lists';
import { href, jump, refresh, ui } from '../../lib/planner/screen';
import { hold, momentOf, wayTo, wayToBed } from '../../lib/planner/today';
import type { Transport, Trip } from '../../lib/types';
import { DiaryField } from './DiaryField';
import { entryTitle } from './DayView';
import { Check, Due } from './ListRow';
import { WAY } from './ways';

/** Draws again when the next thing starts, and when the page is looked at after a while. */
function useMoment(until: string, day: string) {
  useEffect(() => {
    const [h, m] = until.split(':').map(Number);
    const at = new Date(`${day}T00:00`).setHours(h, m, 1);
    const check = () => {
      if (Date.now() >= at && !document.hidden) refresh();
    };
    const timer = setTimeout(check, Math.max(0, at - Date.now()));
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [until, day]);
}

const arrival = (x: Transport) =>
  x.arrives_at && `arrives ${x.arrives_at}${x.arrives_on! > x.leaves_on ? ' the next day' : ''}`;

function Way({ to, link, big }: { to: string; link: string | null; big?: boolean }) {
  if (!link) return null;
  return (
    <a
      className={big ? 'btn' : 'round'}
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Directions to ${to}`}
      title={`Directions to ${to}`}
    >
      <Icon name="directions" />
      {big && 'Directions'}
    </a>
  );
}

/** Numbers and codes, to show at a counter. */
function Ticket({ ride: x }: { ride: Transport }) {
  const list = [
    [WAY[x.way][1], x.number],
    ['Booking code', x.code],
    ['Seat', x.seat],
    ['Terminal or platform', x.terminal],
  ].filter(f => f[1]);
  if (!list.length) return null;
  return (
    <dl className="codes">
      {list.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const about = (e: Entry) =>
  e.type === 'transport' ? [WAY[e.x.way][0], arrival(e.x)].filter(Boolean).join(', ') : e.x.notes.trim();

function Line({ trip: t, day, entry: e }: { trip: Trip; day: string; entry: Entry }) {
  const to = wayTo(e);
  return (
    <li>
      <div className="now-row">
        <span className="now-at">{e.at || ''}</span>
        <a
          className="words"
          href={e.type === 'item' ? href(t, 'day', day) : href(t, 'transport', e.x.id)}
          onClick={ev => {
            if (e.type !== 'item' || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
            ev.preventDefault();
            ui.open = e.key;
            jump(href(t, 'day', day));
          }}
        >
          <b>{entryTitle(e)}</b>
          {about(e) && <small>{about(e).split('\n')[0]}</small>}
        </a>
        {to && <Way to={to.to} link={to.href} />}
      </div>
      {e.type === 'transport' && <Ticket ride={e.x} />}
    </li>
  );
}

function Tonight({ trip: t, day }: { trip: Trip; day: string }) {
  if (!nights(t).includes(day)) return null;
  const bed = beds(t, day)[0];
  const ride = riding(t, day);
  if (!bed && ride) return null; // it is among the things of the day
  if (!bed)
    return (
      <section>
        <h2>Tonight</h2>
        <div className="row">
          <p className={nags(t) ? 'bad' : 'muted'}>No bed for tonight yet</p>
          <a className="link" href={options(t, day) ? href(t, 'bookings') : href(t, 'stay', day)}>
            {options(t, day) ? 'Compare stays' : 'Add a stay'}
          </a>
        </div>
      </section>
    );
  return (
    <section>
      <h2>Tonight</h2>
      <div className="now-row">
        <a className="words" href={href(t, 'stay', bed.id)}>
          <b>{bed.name}</b>
          <small>
            {[
              bed.place !== bed.name && bed.place,
              bed.check_in === day && bed.check_in_at && `check in from ${bed.check_in_at}`,
            ]
              .filter(Boolean)
              .join(', ')}
          </small>
        </a>
        <Way to={bed.name} link={wayToBed(bed)} />
      </div>
      {bed.notes && <p className="text">{bed.notes}</p>}
      {/^https?:\/\//i.test(bed.link) && (
        <a className="link" href={bed.link} target="_blank" rel="noopener noreferrer">
          Open the booking
        </a>
      )}
    </section>
  );
}

function Tomorrow({ trip: t, day }: { trip: Trip; day: string }) {
  const next = addDays(day, 1);
  if (!daysOf(t).includes(next)) return null;
  const [first, ...more] = entries(t, next);
  const what = first
    ? `${[first.at, entryTitle(first)].filter(Boolean).join(' ')}${more.length ? `, then ${more.length} more` : ''}`
    : 'nothing planned yet';
  return (
    <a className="tomorrow" href={href(t, 'day', next)}>
      <span>{`Tomorrow: ${what}`}</span>
      <Icon name="right" />
    </a>
  );
}

export function TodayView({ trip: t, day }: { trip: Trip; day: string }) {
  const { current, next, rest, until } = momentOf(t, day);
  useMoment(until, day);
  const todos = due(t);
  const yesterday = addDays(day, -1);
  const to = next && wayTo(next);
  const empty = !entries(t, day).length;
  return (
    <div className="now">
      {current && (
        <section className="going">
          <div className="now-row">
            <p className="words">
              <b>{`Now: ${entryTitle(current)}`}</b>
              {current.type === 'transport' && <small>{about(current)}</small>}
            </p>
            {current.type === 'item' && wayTo(current) && <Way to={wayTo(current)!.to} link={wayTo(current)!.href} />}
          </div>
          {current.type === 'transport' && <Ticket ride={current.x} />}
        </section>
      )}
      <section>
        {next ? (
          <>
            <h2 className="big-next">
              <span>{next.at ? `Next at ${next.at}` : 'Next'}</span> {entryTitle(next)}
            </h2>
            {about(next) && <p className="text">{about(next)}</p>}
            {next.type === 'transport' && <Ticket ride={next.x} />}
            {to && <Way big to={to.to} link={to.href} />}
          </>
        ) : (
          empty && (
            <>
              <h2 className="big-next">Nothing planned today</h2>
              <a
                className="pill"
                href={href(t, 'day', day)}
                onClick={e => {
                  e.preventDefault();
                  ui.adding = 'day';
                  jump(href(t, 'day', day));
                }}
              >
                <Icon name="plus" />
                Add something
              </a>
            </>
          )
        )}
      </section>
      {rest.length > 0 && (
        <section>
          <h2>{next ? 'Later today' : 'Today'}</h2>
          <ol className="later">
            {rest.map(e => (
              <Line key={e.key} trip={t} day={day} entry={e} />
            ))}
          </ol>
        </section>
      )}
      <Tonight trip={t} day={day} />
      {todos.length > 0 && (
        <section className="tasks">
          <h2>To do</h2>
          <ul>
            {todos.map(x => (
              <li key={keyOf(x)} className={`plan-row${x.done ? ' ticked' : ''}`}>
                <Check item={x} />
                <span className="words">
                  <b>{x.title}</b>
                </span>
                {x.due! < today() && <Due item={x} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Tomorrow trip={t} day={day} />
      <section className="diary-day">
        <h2>Diary</h2>
        <DiaryField
          key={day}
          trip={t}
          day={day}
          hint="How was today?"
          onWriting={on => {
            hold(on ? day : null);
            if (!on && day !== today()) refresh();
          }}
        />
        {daysOf(t).includes(yesterday) && !textOf(t, yesterday) && (
          <a className="link" href={href(t, 'diary')}>{`Write about ${dow(yesterday)}`}</a>
        )}
      </section>
    </div>
  );
}
