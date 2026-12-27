/* The button that opens a search to add something to a day, or for later. */
import { Icon } from '../../components/Icon';
import { PlaceSearch } from '../../components/PlaceSearch';
import { nice } from '../../lib/format';
import { addItem, around } from '../../lib/planner/data';
import { href, refresh, ui } from '../../lib/planner/screen';
import type { Trip } from '../../lib/types';

export function AddField({ trip: t, day }: { trip: Trip; day: string | null }) {
  const focus = day ? 'add-day' : 'add-tray';
  if (ui.adding !== (day ? 'day' : 'tray'))
    return (
      <div className="row left">
        <button
          type="button"
          className={day ? 'pill' : 'link'}
          data-focus={focus}
          onClick={() => {
            ui.adding = day ? 'day' : 'tray';
            refresh();
            document.getElementById('plan-add')?.focus();
          }}
        >
          {day && <Icon name="plus" />}
          {day ? 'Add to this day' : 'Add something for later'}
        </button>
        {day && (
          <a className="link" href={href(t, 'transport', day)}>
            Add transport
          </a>
        )}
      </div>
    );
  return (
    <div className="adder">
      <label htmlFor="plan-add">{day ? `Add to ${nice(day)}` : 'Add for later'}</label>
      <PlaceSearch
        key={day ?? 'tray'}
        id="plan-add"
        hint="Museum, beach, pizza class…"
        free
        near={() => around(t, day)}
        choose={async p => {
          await addItem(t, day, p);
          document.getElementById('plan-add')?.focus();
        }}
      />
      <button
        type="button"
        className="link"
        onClick={() => {
          ui.adding = null;
          ui.focus = focus;
          refresh();
        }}
      >
        Done adding
      </button>
    </div>
  );
}
