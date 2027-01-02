import { useState, type ChangeEvent, type FormEvent, type MouseEvent } from 'react';
import { DateField } from '../../components/DateField';
import { PlaceSearch } from '../../components/PlaceSearch';
import { here } from '../../lib/address';
import { render, setFull } from '../../lib/app';
import { uniq } from '../../lib/format';
import { addStop, changed } from '../../lib/draft';
import { drawMap } from '../../lib/mapView';
import { deleteTrip, saveTrip } from '../../lib/saveTrip';
import { state } from '../../lib/state';
import { update } from '../../lib/store';
import { toast } from '../../lib/toast';
import { ahead, countryName, newStop, takenDays } from '../../lib/trips';
import type { Draft } from '../../lib/types';
import { dropForm } from '../../lib/unfinished';
import type { Page } from '../types';
import { CostField, IdeaFields, PeopleField, RatingField } from './FormFields';
import { StopList } from './StopList';

function heading(draft: Draft, id: number | null) {
  if (id != null) return draft.idea ? 'Edit idea' : 'Edit trip';
  if (draft.quick) return 'Where did you go for the day?';
  return draft.idea ? 'Where do you want to go?' : 'Where did you go?';
}

function TripForm({ draft, id }: { draft: Draft; id: number | null }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [sure, setSure] = useState(false);
  const [marks] = useState(() => takenDays(id));
  const { idea } = draft;
  const isNew = id == null;
  const placeholder =
    uniq(draft.stops.map(s => countryName(s.country)))
      .join(' and ')
      .slice(0, 200) || (idea ? 'Norwegian fjords' : 'Weekend in Lisbon');

  const text = (key: 'name' | 'notes' | 'timing') => ({
    id: key,
    className: 'field',
    autoComplete: 'off',
    value: draft[key],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      draft[key] = e.target.value;
      e.target.removeAttribute('aria-invalid');
      changed();
    },
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const fail = (message: string, field: string) => {
      setError(message);
      document.getElementById(field)?.focus();
    };
    if (!draft.name.trim() && !draft.stops.length) return fail('Add a place, or give it a name.', 'place');
    if (Number.isNaN(draft.length_days)) {
      document.getElementById('length')!.setAttribute('aria-invalid', 'true');
      return fail('Write the number of days, from 1 to 365.', 'length');
    }
    if (Number.isNaN(draft.cost)) {
      document.getElementById('cost')!.setAttribute('aria-invalid', 'true');
      return fail('Write the cost as a number, for example 12400.', 'cost');
    }
    setSaving(true);
    const wrong = await saveTrip(draft, id, placeholder);
    if (wrong) {
      setSaving(false);
      setError(wrong);
    }
  }
  function startOver() {
    const left = { ...draft, kept: false };
    dropForm(here());
    state.draft = null;
    render();
    toast('Started over', () => {
      if (!state.draft || state.view.id !== id) return;
      state.draft = state.form = left;
      state.generation++;
      changed();
      drawMap(true);
    });
  }
  /* With changes, a second press leaves. */
  function cancel(e: MouseEvent) {
    if (saving) return e.preventDefault();
    if (!(draft.dirty || draft.kept) || sure) {
      dropForm(here());
      state.draft = null;
      return;
    }
    e.preventDefault();
    setSure(true);
  }

  return (
    <>
      <h1>{heading(draft, id)}</h1>
      {draft.kept && (
        <div className="hint row">
          <span>This is what you wrote before the page closed. It is not saved yet.</span>
          <button type="button" className="link" disabled={saving} onClick={startOver}>
            {isNew ? 'Start over' : 'Back to the saved trip'}
          </button>
        </div>
      )}
      {isNew && !draft.quick && (
        <p>
          <a className="link" href={idea ? '/new' : '/new-idea'}>
            {idea ? 'Add a trip instead' : 'Just an idea? Add it as an idea'}
          </a>
        </p>
      )}
      <form onSubmit={submit} noValidate>
        <fieldset disabled={saving}>
          <div>
            <label htmlFor="place">Places, in order</label>
            <StopList draft={draft} />
            <PlaceSearch
              id="place"
              hint="City, peak, river, castle…"
              near={() => draft.stops.findLast(s => s.lat != null) || state.home}
              choose={p => void addStop({ ...newStop(p), osm: p.osm })}
            />
            <button
              type="button"
              className="link"
              onClick={() => {
                setFull(true);
                drawMap(true);
              }}
            >
              Find it on the map instead
            </button>
          </div>
          {idea ? (
            <>
              <IdeaFields draft={draft} />
              <div>
                <label htmlFor="timing">More about when</label>
                <input {...text('timing')} maxLength={200} placeholder="After the exams" />
              </div>
            </>
          ) : (
            <DateField
              key={draft.quick ? 'day' : 'days'}
              label={draft.quick ? 'Which day' : 'When'}
              single={draft.quick}
              start={draft.start}
              end={draft.end}
              marks={marks}
              onChange={(a, b) => {
                draft.start = a;
                draft.end = b;
                changed();
              }}
            />
          )}
          {draft.quick ? (
            <div>
              <button
                type="button"
                className="link"
                onClick={() => {
                  draft.quick = false;
                  update();
                }}
              >
                Add more details
              </button>
            </div>
          ) : (
            <>
              <PeopleField draft={draft} />
              {!idea && <RatingField draft={draft} hidden={ahead(draft)} />}
              <CostField draft={draft} />
              <div>
                <label htmlFor="name">Name of the trip</label>
                <input {...text('name')} maxLength={200} placeholder={placeholder} />
              </div>
              <div>
                <label htmlFor="notes">Notes</label>
                <textarea {...text('notes')} maxLength={5000} rows={2} />
              </div>
            </>
          )}
        </fieldset>
        <div className="actions">
          <p className="bad" role="alert">
            {error}
          </p>
          <button className="btn" disabled={saving}>
            {idea ? 'Save idea' : 'Save trip'}
          </button>
          <a
            className={sure ? 'link danger' : 'link'}
            href={isNew ? (idea ? '/ideas' : '/') : `/trip/${id}`}
            onClick={cancel}
          >
            {sure ? 'Discard changes' : 'Cancel'}
          </a>
          {!isNew && (
            <button
              type="button"
              className="link danger"
              disabled={saving}
              onClick={async () => {
                const wrong = await deleteTrip(draft, id);
                if (wrong) setError(wrong);
              }}
            >
              {idea ? 'Delete idea' : 'Delete trip'}
            </button>
          )}
        </div>
      </form>
    </>
  );
}

export function editPage(draft: Draft): Page {
  return {
    split: true,
    map: true,
    top: <TripForm key={state.generation} draft={draft} id={state.view.id as number | null} />,
  };
}
