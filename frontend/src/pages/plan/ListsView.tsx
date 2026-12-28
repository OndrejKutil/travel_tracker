/* What to do and what to pack for a trip, and the packing list to reuse. */
import { useState, type FormEvent } from 'react';
import { Icon } from '../../components/Icon';
import { plural } from '../../lib/format';
import { add, done, fill, keepForNextTime, keyOf, lacks, left, open, type ListName } from '../../lib/planner/lists';
import { href, quiet } from '../../lib/planner/screen';
import { state } from '../../lib/state';
import type { Trip } from '../../lib/types';
import { Check, Due, ListRow } from './ListRow';

const HINT = { todo: 'Add a to-do', packing: 'Add something to pack' };

/** Type, Enter, type the next. */
function AddRow({ trip, list }: { trip: number | null; list: ListName }) {
  const [text, setText] = useState('');
  function take(titles = [text]) {
    const all = titles.filter(x => x.trim());
    setText('');
    if (!all.length) return;
    const last = all.map(x => add(trip, list, x)).at(-1)!;
    document.getElementById(`row-${keyOf(last)}`)?.scrollIntoView({ block: 'nearest' });
  }
  return (
    <form
      className="add-row"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        take();
      }}
    >
      <Icon name="plus" />
      <input
        className="field"
        aria-label={HINT[list]}
        placeholder={HINT[list]}
        data-focus={`add-${list}`}
        autoComplete="off"
        enterKeyHint="enter"
        maxLength={200}
        value={text}
        onChange={e => setText(e.target.value)}
        onBlur={() => take()}
        onPaste={e => {
          // A list pasted from a note: a thing on each line.
          const lines = e.clipboardData.getData('text').split(/\r?\n/);
          if (lines.filter(x => x.trim()).length < 2) return;
          e.preventDefault();
          take([text, ...lines]);
        }}
      />
      {text.trim() && (
        <button className="link" onPointerDown={e => e.preventDefault()}>
          Add
        </button>
      )}
    </form>
  );
}

function Items({ trip, list }: { trip: number | null; list: ListName }) {
  const [all, setAll] = useState(false);
  const rows = open(trip, list);
  const gone = done(trip, list);
  return (
    <>
      <ol className="plan" data-items>
        {rows.map((x, i) => (
          <ListRow key={keyOf(x)} item={x} index={i} ticks={trip != null} />
        ))}
      </ol>
      <AddRow trip={trip} list={list} />
      {gone.length > 0 && (
        <div className="gone">
          <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>
            {`${gone.length} ${list === 'todo' ? 'done' : 'packed'}`}
            <Icon name="down" />
          </button>
          {all && (
            <ul>
              {gone.map(x => (
                <li key={keyOf(x)} className="ticked plan-row">
                  <Check item={x} />
                  <span className="words">
                    <b>{x.title}</b>
                  </span>
                  <Due item={x} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

const NAMES: Record<ListName, string> = { todo: 'To do', packing: 'Packing' };

function Mine({ trip: t }: { trip: Trip }) {
  const more = lacks(t.id, null);
  return (
    <section className="tasks one" data-day="mine" data-list>
      <a className="link back" href={href(t, 'lists', 'packing')}>
        <Icon name="left" />
        Packing for this trip
      </a>
      <h2>My packing list</h2>
      <p className="muted">What you take on every trip. Add it to any trip in one press.</p>
      {more.length > 0 && (
        <button type="button" className="pill" onClick={() => keepForNextTime(t)}>
          <Icon name="plus" />
          {`Copy ${plural(more.length, 'thing')} from this trip`}
        </button>
      )}
      <Items trip={null} list="packing" />
    </section>
  );
}

export function ListsView({ trip: t }: { trip: Trip }) {
  const { arg } = state.view;
  if (arg === 'mine') return <Mine trip={t} />;
  const on: ListName = arg === 'packing' ? 'packing' : 'todo';
  const count = (list: ListName) => {
    const n = left(t.id, list);
    return n ? `${n} left` : done(t.id, list).length ? 'All done' : '';
  };
  const lacking = lacks(null, t.id).length;
  return (
    <>
      <div className="seg scope which" role="group" aria-label="Which list">
        {(['todo', 'packing'] as const).map(k => (
          <button key={k} type="button" aria-pressed={k === on} onClick={() => quiet(href(t, 'lists', k))}>
            {NAMES[k]}
            <span className="count">{left(t.id, k) || ''}</span>
          </button>
        ))}
      </div>
      <div className="two-lists">
        {(['todo', 'packing'] as const).map(k => (
          <section key={k} className={k === on ? 'tasks' : 'tasks other'} data-day={k} data-list>
            <div className="title">
              <h2>{NAMES[k]}</h2>
              <span className="muted">{count(k)}</span>
            </div>
            {k === 'packing' && (
              <div className="row left">
                {lacking > 0 && (
                  <button type="button" className="pill" onClick={() => void fill(t)}>
                    <Icon name="plus" />
                    Add my packing list
                  </button>
                )}
                <a className="link" href={href(t, 'lists', 'mine')}>
                  {lacking ? 'Edit it' : 'My packing list'}
                </a>
              </div>
            )}
            <Items trip={t.id} list={k} />
          </section>
        ))}
      </div>
    </>
  );
}
