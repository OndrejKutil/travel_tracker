/* Every day side by side (stacked on a phone). */
import { go } from '../../lib/address';
import { Icon } from '../../components/Icon';
import { brief, nice } from '../../lib/format';
import { beds, daysOf, entries, nags, nights, riding, type Entry } from '../../lib/planner/data';
import { href, jump, ui } from '../../lib/planner/screen';
import type { Trip } from '../../lib/types';
import { entryTitle } from './DayView';
import { WAY } from './ways';

function line(e: Entry) {
  const extra =
    e.type === 'transport'
      ? WAY[e.x.way][0].toLowerCase()
      : [e.x.with_people && 'with people', e.x.physical && 'physical'].filter(Boolean).join(', ');
  return [e.at, extra].filter(Boolean).join(', ') || 'Any time';
}

function Bed({ trip: t, day }: { trip: Trip; day: string }) {
  if (!nights(t).includes(day)) return <p className="bed muted">{daysOf(t).length > 1 ? 'Last day' : ''}</p>;
  const bed = beds(t, day)[0];
  const ride = riding(t, day);
  const fine = bed || ride || !nags(t);
  const to = bed ? href(t, 'stay', bed.id) : ride ? href(t, 'transport', ride.id) : href(t, 'stay', day);
  const text = bed ? (bed.place && bed.place.length < 24 ? bed.place : bed.name) : ride ? 'On the way' : 'No bed yet';
  return (
    <a className={`bed ${fine ? '' : 'lack'}`} href={to}>
      <Icon name={fine ? 'stay' : 'warn'} />
      {text}
    </a>
  );
}

function Column({ trip: t, day }: { trip: Trip; day: string }) {
  function press(e: Entry) {
    if (e.type === 'transport') go(href(t, 'transport', e.x.id));
    else {
      ui.open = e.key;
      jump(href(t, 'day', day));
    }
  }
  return (
    <section className="col" data-day={day} data-list>
      <h2 className="h3">
        <a href={href(t, 'day', day)}>
          <span className="big">{brief(day)}</span>
          <span className="little">{nice(day)}</span>
        </a>
      </h2>
      <div className="cards" data-items>
        {entries(t, day).map(e => (
          <button key={e.key} type="button" className="card" data-key={e.key} onClick={() => press(e)}>
            <b>{entryTitle(e)}</b>
            <small>{line(e)}</small>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="plus"
        aria-label={`Add to ${nice(day)}`}
        onClick={() => {
          ui.adding = 'day';
          jump(href(t, 'day', day));
        }}
      >
        <Icon name="plus" />
      </button>
      <Bed trip={t} day={day} />
    </section>
  );
}

export function AllDays({ trip }: { trip: Trip }) {
  const days = daysOf(trip);
  if (!days.length) return null;
  return (
    <div className="board" style={{ '--n': days.length } as React.CSSProperties}>
      {days.map(d => (
        <Column key={d} trip={trip} day={d} />
      ))}
    </div>
  );
}
