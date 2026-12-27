import { plural } from '../../lib/format';
import { arrange, daysOf, entries, outside } from '../../lib/planner/data';
import { refresh } from '../../lib/planner/screen';
import type { Trip } from '../../lib/types';

export function Notices({ trip: t }: { trip: Trip }) {
  const out = outside(t);
  function park() {
    const keys = [...entries(t, null).map(e => e.key), ...out.map(x => `item:${x.id}`)];
    void arrange(t, null, keys);
    refresh();
  }
  return (
    <>
      {!daysOf(t).length && (
        <p className="hint">
          Pick the exact days in “Edit trip” to plan it day by day. Until then you can collect things to do and bookings
          here.
        </p>
      )}
      {out.length > 0 && (
        <div className="hint row">
          <span>{`${plural(out.length, 'thing is', 'things are')} on days outside this trip: ${out.map(x => x.title).join(', ')}.`}</span>
          <button type="button" className="link" onClick={park}>
            Put them in “Not planned yet”
          </button>
        </div>
      )}
    </>
  );
}
