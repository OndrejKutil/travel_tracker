/* A quick start: tick the countries you have been to. Each becomes a trip without a date. */
import { useState } from 'react';
import { Globe } from '../components/Globe';
import { Icon } from '../components/Icon';
import { go } from '../lib/address';
import { rpc } from '../lib/api';
import { load } from '../lib/app';
import { plural, uniq } from '../lib/format';
import { fold } from '../lib/search';
import { state } from '../lib/state';
import { toast } from '../lib/toast';
import { ahead, countryName, real } from '../lib/trips';
import type { Page } from './types';

const EMPTY = ['BV', 'HM', 'UM']; // nobody lives there and hardly anyone goes
let ticked: string[] = []; // kept while the page is open, in case someone looks elsewhere

async function add(codes: string[]) {
  const made: { id: number; code: string }[] = [];
  let wrong = '';
  const left = [...codes];
  // A few at a time. The first refusal stops the rest, which stay ticked.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let code = left.shift(); code && !wrong; code = left.shift())
        try {
          const id = await rpc<number>('travel_save_trip', {
            p_id: null,
            p: { name: countryName(code), currency: state.profile.currency, stops: [{ country: code }] },
          });
          made.push({ id, code });
        } catch (e) {
          wrong ||= (e as Error).message;
        }
    }),
  );
  return { made, wrong };
}

function Countries() {
  const [on, setOn] = useState(ticked);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const been = uniq(
    real()
      .filter(t => !ahead(t))
      .flatMap(t => t.stops.map(s => s.country)),
  );
  const change = (next: string[]) => setOn((ticked = next));
  const toggle = (c: string) => {
    if (busy || been.includes(c)) return;
    setError('');
    change(ticked.includes(c) ? ticked.filter(x => x !== c) : [...ticked, c]);
  };
  const all = Object.keys(state.countries)
    .filter(c => !EMPTY.includes(c))
    .sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const words = fold(text.trim());
  const list = all.filter(c => fold(countryName(c)).includes(words));
  const open = list.filter(c => !been.includes(c));

  async function save() {
    if (!on.length) return setError('Tick at least one country.');
    setBusy(true);
    setError('');
    const { made, wrong } = await add(on);
    change(on.filter(c => !made.some(m => m.code === c)));
    await load(false);
    setBusy(false);
    if (wrong) return setError(`${made.length ? `Added ${made.length}. ` : ''}Not all saved: ${wrong}`);
    go('/');
    toast(`Added ${plural(made.length, 'country', 'countries')}`, () => {
      rpc('travel_set_deleted', { p_trips: made.map(m => m.id), p_stops: [], p_deleted: true }).then(
        () => load(),
        (e: Error) => toast(`Could not undo: ${e.message}`),
      );
    });
  }

  return (
    <div className="tick">
      <div>
        <h1>Which countries have you been to?</h1>
        <p className="lead">
          Each one is added as a trip without a date. You can add the dates and places later, or leave it like this.
        </p>
        <div className="lookup">
          <Icon name="search" />
          <input
            className="field"
            aria-label="Find a country"
            placeholder="Find a country"
            autoComplete="off"
            enterKeyHint="done"
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') setText('');
              if (e.key !== 'Enter' || !words || !open.length) return;
              // The one whose name starts like that, or the only one left.
              const first = open.find(c => fold(countryName(c)).startsWith(words)) ?? open[0];
              toggle(first);
              setText('');
            }}
          />
        </div>
        <div className="chips">
          {list.map(c => (
            <button
              key={c}
              type="button"
              className="chip"
              aria-pressed={been.includes(c) || on.includes(c)}
              disabled={busy || been.includes(c)}
              title={been.includes(c) ? 'Already on your map' : undefined}
              onClick={() => toggle(c)}
            >
              {(been.includes(c) || on.includes(c)) && <Icon name="check" />}
              {countryName(c)}
            </button>
          ))}
        </div>
        {!list.length && <p className="muted">No country is called that.</p>}
        <div className="actions">
          <p className="bad" role="alert">
            {error}
          </p>
          <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
            {busy ? 'Adding…' : on.length ? `Add ${plural(on.length, 'country', 'countries')}` : 'Add countries'}
          </button>
          <a className="link" href="/" onClick={() => (ticked = [])}>
            Cancel
          </a>
        </div>
      </div>
      <Globe
        label={`A globe with the ${plural(been.length + on.length, 'country', 'countries')} you ticked`}
        been={[...been, ...on]}
        rotate={[-6, -36]}
        press={toggle}
      />
    </div>
  );
}

export const countriesPage = (): Page => ({ editing: true, top: <Countries /> });
