/* One day: its things in order, where to sleep, and adding more. */
import type { KeyboardEvent } from 'react';
import { Icon } from '../../components/Icon';
import { far, km, metres, nice } from '../../lib/format';
import { textOf } from '../../lib/planner/diary';
import { thisDay } from '../../lib/planner/today';
import { map } from '../../lib/map';
import { beds, entries, move, nags, nights, options, placed, riding, type Entry } from '../../lib/planner/data';
import { href, refresh, ui } from '../../lib/planner/screen';
import { state } from '../../lib/state';
import type { MaybePoint, Trip } from '../../lib/types';
import { AddField } from './AddField';
import { DiaryField } from './DiaryField';
import { ItemDetail } from './ItemDetail';
import { WAY } from './ways';

export const entryTitle = (e: Entry) => (e.type === 'item' ? e.x.title : `${e.x.from_name} to ${e.x.to_name}`);

function about(e: Entry) {
  if (e.type === 'transport') {
    const x = e.x;
    const arrival = x.arrives_at && `arrives ${x.arrives_at}${x.arrives_on! > x.leaves_on ? ' the next day' : ''}`;
    return [WAY[x.way][0], arrival, x.baggage].filter(Boolean).join(', ');
  }
  const x = e.x;
  const words = [
    x.notes.split('\n')[0].slice(0, 90),
    x.elevation != null && metres(x.elevation),
    x.with_people && 'With people',
    x.physical && 'Physical',
  ];
  return words.filter(Boolean).join(', ') || (placed(x) ? x.area : '');
}

function Row({ trip: t, day, list, index: i }: { trip: Trip; day: string; list: Entry[]; index: number }) {
  const e = list[i];
  const prev = list
    .slice(0, i)
    .reverse()
    .map((p): MaybePoint => (p.type === 'item' ? p.x : { lat: p.x.to_lat, lon: p.x.to_lon }))
    .find(placed);
  const d = e.type === 'item' && prev && placed(e.x) ? km(prev, e.x) : 0;
  const open = ui.open === e.key;

  function step(ev: KeyboardEvent) {
    const to = i + (({ ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[ev.key] || 0);
    if (to === i) return;
    ev.preventDefault();
    if (to < 0 || to >= list.length) return;
    ui.focus = `grip-${e.key}`;
    move(t, e.key, day, to);
  }
  function toggle() {
    ui.open = open ? null : e.key;
    ui.focus = `head-${e.key}`;
    refresh();
    if (ui.open && e.type === 'item' && placed(e.x)) map.focus({ points: [e.x], countries: [], most: 14 });
  }
  const inside = (
    <>
      <span className="words">
        <b>{entryTitle(e)}</b>
        <small>{[about(e), d >= 0.1 && `${far(d)} away`].filter(Boolean).join(', ')}</small>
      </span>
      <span className="at">{e.at || ''}</span>
      <Icon name={e.type === 'item' ? 'down' : 'right'} />
    </>
  );
  return (
    <li data-key={e.key} id={`row-${e.key}`}>
      <div className="plan-row">
        <button
          type="button"
          className="grip"
          data-grip
          data-focus={`grip-${e.key}`}
          title="Drag to move"
          aria-label={`Move ${entryTitle(e)}, ${i + 1} of ${list.length}, with the arrow keys`}
          onKeyDown={step}
        >
          <Icon name="dots" />
        </button>
        <span className="num-badge">{i + 1}</span>
        {e.type === 'item' ? (
          <button type="button" className="head" data-focus={`head-${e.key}`} aria-expanded={open} onClick={toggle}>
            {inside}
          </button>
        ) : (
          <a className="head" data-focus={`head-${e.key}`} href={href(t, 'transport', e.x.id)}>
            {inside}
          </a>
        )}
      </div>
      {open && e.type === 'item' && (
        <ItemDetail key={state.dataVersion} trip={t} day={day} itemKey={e.key} item={e.x} />
      )}
    </li>
  );
}

/** Where the night after this day is spent. */
function Sleep({ trip: t, day }: { trip: Trip; day: string }) {
  if (!nights(t).includes(day)) return null;
  const bed = beds(t, day)[0];
  const ride = riding(t, day);
  const compare = options(t, day);
  const nag = nags(t);
  if (bed)
    return (
      <p className="sleep">
        <Icon name="stay" />
        <a href={href(t, 'stay', bed.id)}>{`Sleep: ${bed.name}`}</a>
        {bed.check_in === day && bed.check_in_at && <span className="muted">{`check in from ${bed.check_in_at}`}</span>}
      </p>
    );
  if (ride)
    return (
      <p className="sleep muted">
        <Icon name="stay" />
        {`On the way overnight: ${ride.from_name} to ${ride.to_name}`}
      </p>
    );
  return (
    <p className={`sleep ${nag ? 'bad' : 'muted'}`}>
      <Icon name={nag ? 'warn' : 'stay'} />
      <span>No bed for this night yet</span>
      <a className="link" href={compare ? href(t, 'bookings') : href(t, 'stay', day)}>
        {compare ? 'Compare stays' : 'Add a stay'}
      </a>
    </p>
  );
}

export function DayView({ trip: t, day }: { trip: Trip; day: string }) {
  const list = entries(t, day);
  return (
    <section className="day" data-day={day} data-list>
      <h2>{nice(day)}</h2>
      <ol className="plan" data-items>
        {list.map((e, i) => (
          <Row key={e.key} trip={t} day={day} list={list} index={i} />
        ))}
      </ol>
      {!list.length && <p className="muted empty">Nothing planned for this day yet.</p>}
      <Sleep trip={t} day={day} />
      <AddField trip={t} day={day} />
      {(day <= thisDay() || textOf(t, day)) && (
        <div className="diary-day">
          <h3>Diary</h3>
          <DiaryField trip={t} day={day} hint="A few lines about this day" />
        </div>
      )}
    </section>
  );
}
