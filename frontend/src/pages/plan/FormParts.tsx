/* What the forms of a stay and of transport share. */
import { swap } from '../../lib/address';
import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { CurrencyMenu } from '../../components/Menu';
import { PlaceSearch } from '../../components/PlaceSearch';
import { setFull } from '../../lib/app';
import { amount, clock } from '../../lib/format';
import { drawMap } from '../../lib/mapView';
import { around, remove } from '../../lib/planner/data';
import { check, formChanged, saveForm, setSpot, SPOTS, type PlanForm } from '../../lib/planner/forms';
import { href, ui } from '../../lib/planner/screen';
import { update } from '../../lib/store';

type Values = Record<string, unknown>;
const values = (form: PlanForm) => form.v as unknown as Values;

interface TextProps extends Omit<InputHTMLAttributes<HTMLInputElement | HTMLTextAreaElement>, 'form'> {
  form: PlanForm;
  id: string;
  field: string;
  label: string;
  rows?: number;
}

export function TextField({ form, id, field, label, ...more }: TextProps) {
  const Field = (more.rows ? 'textarea' : 'input') as 'input';
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <Field
        id={id}
        className="field"
        autoComplete="off"
        maxLength={200}
        defaultValue={(values(form)[field] as string) || ''}
        {...more}
        onChange={e => {
          values(form)[field] = e.target.value;
          e.target.removeAttribute('aria-invalid');
          form.dirty = true;
        }}
      />
    </div>
  );
}

export function TimeField({ form, id, field, label }: { form: PlanForm; id: string; field: string; label: string }) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="field"
        autoComplete="off"
        inputMode="numeric"
        placeholder="9:30"
        defaultValue={(values(form)[field] as string) || ''}
        onChange={e => {
          form.dirty = true;
          e.target.removeAttribute('aria-invalid');
          values(form)[field] = clock(e.target.value);
          update(); // the day something arrives follows from the times
        }}
        onBlur={e => {
          const v = values(form)[field] as string | null | undefined;
          if (v) e.target.value = v;
          if (v === undefined && field in form.v) e.target.setAttribute('aria-invalid', 'true');
        }}
      />
    </div>
  );
}

export function PriceField({ form }: { form: PlanForm }) {
  return (
    <div>
      <label htmlFor="price">Price per person</label>
      <div className="cost">
        <input
          id="price"
          className="field"
          inputMode="decimal"
          autoComplete="off"
          placeholder="Amount"
          defaultValue={form.v.price ?? ''}
          onChange={e => {
            form.v.price = amount(e.target.value);
            e.target.removeAttribute('aria-invalid');
            form.dirty = true;
          }}
        />
        <CurrencyMenu
          value={form.v.currency}
          onPick={c => {
            form.v.currency = c;
            form.dirty = true;
            update();
          }}
        />
      </div>
    </div>
  );
}

/** A name with a place on the map: typed freely, or picked from what the search finds. */
export function SpotField(props: { form: PlanForm; id: keyof typeof SPOTS; label: string; hint: string }) {
  const { form, id, label, hint } = props;
  const day = () => (form.type === 'transport' ? form.v.leaves_on : form.v.check_in);
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <PlaceSearch
        id={id}
        hint={hint}
        keep
        value={values(form)[SPOTS[id][0]] as string}
        near={() => around(form.t, day())}
        typed={text => {
          setSpot(id, text, null, null);
          formChanged(form);
        }}
        choose={p => {
          setSpot(id, p.city || p.country_name || '', p.lat, p.lon);
          formChanged(form);
          drawMap(true);
        }}
      />
    </div>
  );
}

export const OnMap = () => (
  <button
    type="button"
    className="link only-small"
    onClick={() => {
      setFull(true);
      drawMap(true);
    }}
  >
    Find it on the map instead
  </button>
);

export function PlanFormFrame({ form, children }: { form: PlanForm; children: ReactNode }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [sure, setSure] = useState(false);
  const { t, type, old } = form;
  const noun = type === 'stay' ? 'stay' : 'transport';
  const back = href(t, 'bookings');

  async function submit(e: FormEvent) {
    e.preventDefault();
    flushSync(() => setError(''));
    const problem = check(form);
    if (problem) {
      setError(problem.message);
      const field = problem.field ? document.getElementById(problem.field) : null;
      field?.setAttribute('aria-invalid', 'true');
      field?.focus();
      return;
    }
    setSaving(true);
    try {
      await saveForm(form);
      ui.form = null;
      ui.open = null;
      swap(back);
    } catch (x) {
      setSaving(false);
      setError(`Not saved: ${(x as Error).message}`);
    }
  }
  /* With changes, a second press leaves. */
  function leave() {
    if (form.dirty && !sure) return setSure(true);
    ui.form = null;
    swap(back);
  }
  function drop() {
    if (!old) return;
    ui.form = null;
    const name = 'name' in old ? old.name : `${old.from_name} to ${old.to_name}`;
    swap(back);
    setTimeout(() => remove(t, type, old, name), 60);
  }
  return (
    <>
      <h1>{old ? `Edit ${noun}` : type === 'stay' ? 'Add a stay' : 'Add transport'}</h1>
      <form onSubmit={submit} noValidate onInput={() => setError('')}>
        {children}
        <div className="actions">
          <p className="bad" role="alert">
            {error}
          </p>
          <button className="btn" disabled={saving}>{`Save ${noun}`}</button>
          <button type="button" className={sure ? 'link danger' : 'link'} onClick={leave}>
            {sure ? 'Discard changes' : 'Cancel'}
          </button>
          {old && <button type="button" className="link danger" onClick={drop}>{`Delete ${noun}`}</button>}
        </div>
      </form>
    </>
  );
}
