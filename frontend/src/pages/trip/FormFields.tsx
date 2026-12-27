/* Who with, how good it was and what it cost. */
import { useState, type KeyboardEvent } from 'react';
import { Icon } from '../../components/Icon';
import { CurrencyMenu } from '../../components/Menu';
import { amount, MONTHS, uniq } from '../../lib/format';
import { changed } from '../../lib/draft';
import { state } from '../../lib/state';
import type { Draft } from '../../lib/types';

export function PeopleField({ draft }: { draft: Draft }) {
  const [text, setText] = useState('');
  const [known] = useState(() => uniq(state.trips!.flatMap(t => t.people || [])));
  function take() {
    const name = text.trim();
    setText('');
    if (name && !draft.people.includes(name)) {
      draft.people.push(name);
      changed();
    }
  }
  const toggle = (name: string) => {
    draft.people = draft.people.includes(name) ? draft.people.filter(x => x !== name) : [...draft.people, name];
    changed();
  };
  return (
    <div>
      <label htmlFor="people">Who with</label>
      <div className="chips" hidden={!draft.people.length && !known.length}>
        {uniq([...draft.people, ...known]).map(name => (
          <button
            key={name}
            type="button"
            className="chip"
            aria-pressed={draft.people.includes(name)}
            onClick={() => toggle(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <input
        className="field"
        id="people"
        autoComplete="off"
        placeholder="Add a name"
        maxLength={100}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            take();
          }
        }}
        onBlur={take}
      />
    </div>
  );
}

export function RatingField({ draft, hidden }: { draft: Draft; hidden: boolean }) {
  return (
    <div hidden={hidden}>
      <span className="label">How good was it</span>
      <div className="stars pickable">
        {[1, 2, 3, 4, 5].map(n => (
          <button
            key={n}
            type="button"
            aria-label={`${n} out of 5`}
            aria-pressed={draft.rating === n}
            onClick={() => {
              draft.rating = draft.rating === n ? null : n;
              changed();
            }}
          >
            <Icon name="star" className={n <= (draft.rating || 0) ? 'on' : undefined} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** For an idea: how long it takes and which months are good. */
export function IdeaFields({ draft }: { draft: Draft }) {
  const [text, setText] = useState(String(draft.length_days ?? ''));
  const months = draft.months || [];
  return (
    <>
      <div>
        <label htmlFor="length">How many days</label>
        <input
          className="field short"
          id="length"
          inputMode="numeric"
          autoComplete="off"
          placeholder="7"
          maxLength={3}
          value={text}
          onChange={e => {
            const v = e.target.value.trim();
            setText(e.target.value);
            draft.length_days = v ? (/^[1-9]\d*$/.test(v) && +v <= 365 ? +v : NaN) : null;
            e.target.removeAttribute('aria-invalid');
            changed();
          }}
        />
      </div>
      <div role="group" aria-labelledby="months">
        <span className="label" id="months">
          Good months
        </span>
        <div className="good-months">
          {MONTHS.map((name, i) => (
            <button
              key={name}
              type="button"
              className="chip"
              aria-label={name}
              aria-pressed={months.includes(i + 1)}
              onClick={() => {
                draft.months = months.includes(i + 1)
                  ? months.filter(m => m !== i + 1)
                  : [...months, i + 1].sort((a, b) => a - b);
                changed();
              }}
            >
              {name.slice(0, 3)}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

export function CostField({ draft }: { draft: Draft }) {
  const [text, setText] = useState(String(draft.cost ?? ''));
  return (
    <div>
      <label htmlFor="cost">{draft.idea ? 'Budget' : 'Cost'}</label>
      <div className="cost">
        <input
          className="field"
          id="cost"
          inputMode="decimal"
          autoComplete="off"
          placeholder="Amount"
          value={text}
          onChange={e => {
            setText(e.target.value);
            draft.cost = amount(e.target.value);
            e.target.removeAttribute('aria-invalid');
            changed();
          }}
        />
        <CurrencyMenu
          value={draft.currency}
          onPick={c => {
            draft.currency = c;
            changed();
          }}
        />
      </div>
    </div>
  );
}
