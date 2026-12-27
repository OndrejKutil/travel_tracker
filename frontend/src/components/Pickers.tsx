/* The year and the abroad/local switches above the lists. */
import { uniq } from '../lib/format';
import { render } from '../lib/app';
import { state } from '../lib/state';
import { real, setScope, yearsOf } from '../lib/trips';
import { Menu } from './Menu';

export function YearPicker() {
  const years = uniq(real().flatMap(yearsOf)).sort().reverse();
  if (years.length < 2) return null;
  const set = (year: string) => () => {
    state.year = year;
    render();
  };
  return (
    <Menu
      face={state.year || 'All years'}
      items={[
        { label: 'All years', current: !state.year, pick: set('') },
        ...years.map(y => ({ label: y, current: y === state.year, pick: set(y) })),
      ]}
      className="pill"
      label={`Year: ${state.year || 'all'}`}
    />
  );
}

export function ScopePicker() {
  if (!real().length) return null;
  return (
    <div className="seg scope" role="group" aria-label="Which trips">
      {(
        [
          ['abroad', 'Abroad'],
          ['local', 'Local'],
        ] as const
      ).map(([k, text]) => (
        <button
          key={k}
          type="button"
          aria-pressed={state.scope === k}
          onClick={() => {
            setScope(k);
            render();
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
