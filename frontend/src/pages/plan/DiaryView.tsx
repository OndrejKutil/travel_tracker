/* The story of the trip, day by day. Pressing a day's text writes in it. */
import { daysFrom, nice, range } from '../../lib/format';
import { entries, exact } from '../../lib/planner/data';
import { written } from '../../lib/planner/diary';
import { thisDay } from '../../lib/planner/today';
import { stopName } from '../../lib/trips';
import type { Trip } from '../../lib/types';
import { DiaryField } from './DiaryField';
import { entryTitle } from './DayView';

/** What the plan or the places say about the day, to remember it by. */
function hints(t: Trip, day: string) {
  const planned = entries(t, day).map(entryTitle);
  const places = t.stops.filter(s => s.arrived && s.arrived <= day && day <= (s.left || s.arrived)).map(stopName);
  return (planned.length ? planned : places).join(', ');
}

export function DiaryView({ trip: t }: { trip: Trip }) {
  const own = exact(t.start) ? daysFrom(t.start, exact(t.end) ? t.end : t.start) : [];
  const past = own.filter(d => d <= thisDay());
  const days = [...new Set([...past, ...written(t)])].sort();
  return (
    <>
      {!own.length && (
        <div className="hint row">
          <span>The diary goes by day, and this trip has no exact dates yet.</span>
          <a className="link" href={`/edit/${t.id}`}>
            Add dates
          </a>
        </div>
      )}
      {own.length > 0 && !past.length && (
        <p className="lead">{`You can start writing on ${range(own[0], null)}, the first day.`}</p>
      )}
      {days.map(d => (
        <section key={d} className="diary-day">
          <h2 className="h3">{nice(d)}</h2>
          {own.includes(d) ? (
            <p className="muted">{hints(t, d)}</p>
          ) : (
            own.length > 0 && <p className="muted">Outside the dates of this trip</p>
          )}
          <DiaryField trip={t} day={d} hint="Write about this day" />
        </section>
      ))}
    </>
  );
}
