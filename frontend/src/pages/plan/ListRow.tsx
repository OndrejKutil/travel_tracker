import type { KeyboardEvent, ReactNode } from 'react';
import { DateField } from '../../components/DateField';
import { Icon } from '../../components/Icon';
import { range, today } from '../../lib/format';
import { change, flushLists, keyOf, open as openRows, remove, reorder, tick, unsaved } from '../../lib/planner/lists';
import { waitingIds } from '../../lib/planner/outbox';
import { refresh, ui } from '../../lib/planner/screen';
import type { ListItem } from '../../lib/types';

export function Check({ item: x }: { item: ListItem }) {
  return (
    <button
      type="button"
      role="checkbox"
      className="check"
      id={`check-${keyOf(x)}`}
      aria-checked={x.done}
      aria-label={x.title}
      onClick={() => tick(x)}
    >
      <span>{x.done && <Icon name="check" />}</span>
    </button>
  );
}

export function Due({ item: x }: { item: ListItem }): ReactNode {
  if (unsaved(x)) return <small className="bad">Not saved</small>;
  if (waitingIds('travel_list_save').has(x.id)) return <small>Saved on this device</small>;
  if (!x.due) return null;
  const now = today();
  if (x.due === now) return <small>Today</small>;
  return (
    <small className={x.due < now && !x.done ? 'bad' : ''}>
      {range(x.due, null, x.due.slice(0, 4) === now.slice(0, 4))}
    </small>
  );
}

/** One thing still to do or to pack. Pressing it opens its name, date and removing. */
export function ListRow({ item: x, index: i, ticks }: { item: ListItem; index: number; ticks: boolean }) {
  const key = keyOf(x);
  const open = ui.open === key;
  function step(e: KeyboardEvent) {
    const to = i + (({ ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[e.key] || 0);
    if (to === i) return;
    e.preventDefault();
    if (to < 0 || to >= openRows(x.trip, x.list).length) return;
    ui.focus = `grip-${key}`;
    reorder(x, to);
  }
  function toggle() {
    ui.open = open ? null : key;
    ui.focus = `head-${key}`;
    refresh();
  }
  return (
    <li data-key={key} data-own id={`row-${key}`} className={x.done ? 'ticked' : undefined}>
      <div className="plan-row">
        {ticks && <Check item={x} />}
        <button type="button" className="head" data-focus={`head-${key}`} aria-expanded={open} onClick={toggle}>
          <span className="words">
            <b>{x.title}</b>
          </span>
          <Due item={x} />
        </button>
        <button
          type="button"
          className="grip"
          data-grip
          data-focus={`grip-${key}`}
          title="Drag to move"
          aria-label={`Move ${x.title} with the arrow keys`}
          onKeyDown={step}
        >
          <Icon name="dots" />
        </button>
      </div>
      {open && (
        <div className="detail">
          <div>
            <label htmlFor="rename">Name</label>
            <input
              id="rename"
              className="field"
              autoComplete="off"
              maxLength={200}
              defaultValue={x.title}
              onChange={e => {
                if (e.target.value.trim()) change(x, { title: e.target.value });
              }}
              onBlur={e => {
                if (!e.target.value.trim()) e.target.value = x.title;
                flushLists();
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') toggle();
              }}
            />
          </div>
          {x.list === 'todo' && (
            <DateField
              label="Do it by"
              exact
              single
              empty="No date"
              start={x.due}
              end={null}
              onChange={due => {
                change(x, { due });
                flushLists();
              }}
            />
          )}
          <div className="row left">
            <button type="button" className="pill" onClick={toggle}>
              Done editing
            </button>
            <button type="button" className="link danger" onClick={() => remove(x)}>
              Remove
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
