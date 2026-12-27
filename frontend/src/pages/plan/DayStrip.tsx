import { dow, nice, plural } from '../../lib/format';
import { daysOf, entries, flush, missing, nags } from '../../lib/planner/data';
import { href, quiet, ui } from '../../lib/planner/screen';
import type { Trip } from '../../lib/types';

export function DayStrip({ trip: t, day }: { trip: Trip; day: string | null }) {
  const lack = new Set(nags(t) ? missing(t) : []);
  function pick(d: string) {
    flush();
    ui.open = null;
    ui.focus = `day-${d}`;
    quiet(href(t, 'day', d));
  }
  return (
    <div className="strip" role="group" aria-label="Day">
      {daysOf(t).map(d => (
        <button
          key={d}
          type="button"
          data-day={d}
          data-focus={`day-${d}`}
          className={lack.has(d) ? 'lack' : ''}
          aria-pressed={d === day}
          aria-label={`${nice(d)}, ${plural(entries(t, d).length, 'thing')}${lack.has(d) ? ', no bed yet' : ''}`}
          onClick={() => pick(d)}
        >
          <span>{dow(d).slice(0, 3)}</span>
          <b>{+d.slice(8)}</b>
        </button>
      ))}
    </div>
  );
}
