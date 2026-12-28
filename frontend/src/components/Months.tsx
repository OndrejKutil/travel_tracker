/* The year as twelve letters, the good months filled in. */
import { MONTHS } from '../lib/format';
import { monthsText } from '../lib/ideas';

export const Months = ({ good }: { good?: number[] }) =>
  good?.length ? (
    <span className="year-strip" role="img" aria-label={`Good months: ${monthsText(good)}`}>
      {MONTHS.map((name, i) => (
        <span key={name} title={name} className={good.includes(i + 1) ? 'good' : undefined}>
          {name[0]}
        </span>
      ))}
    </span>
  ) : null;
