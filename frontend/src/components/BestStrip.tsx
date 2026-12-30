/* Good dates as a row of days: which are holidays, which have to be taken off, and which are free anyway. */
import { holiday, span } from '../lib/best';
import { dow } from '../lib/format';
import type { BestDates } from '../lib/types';

/** More would not fit in a row. */
const MOST = 16;

export const BestStrip = ({ dates }: { dates: Omit<BestDates, 'id' | 'note'> }) => {
  const days = span(dates);
  return days.length > MOST ? null : (
    <span className="best-strip" aria-hidden="true">
      {days.map(d => (
        <span key={d} className={dates.off.includes(d) ? 'off' : holiday(d) ? 'holiday' : undefined}>
          {dow(d)[0]}
        </span>
      ))}
    </span>
  );
};
