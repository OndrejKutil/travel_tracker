import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Chips } from '../../components/Chips';
import { DateField } from '../../components/DateField';
import { addDays } from '../../lib/format';
import { formChanged, usualArrival, type PlanForm } from '../../lib/planner/forms';
import { update } from '../../lib/store';
import { PlanFormFrame, PriceField, SpotField, TextField, TimeField } from './FormParts';
import { WAY } from './ways';

const BAGS = ['Small bag', 'Hand luggage', 'Checked bag'].map(b => [b, b] as const);

export function TransportForm({ form }: { form: Extract<PlanForm, { type: 'transport' }> }) {
  const { v, t } = form;
  const [more, setMore] = useState(() => !!(v.seat || v.terminal || v.code || v.link || v.notes));
  const arrives = form.own ?? usualArrival(v);
  const touched = () => {
    form.dirty = true;
    update();
  };
  return (
    <PlanFormFrame form={form}>
      <div>
        <span className="label">How</span>
        <Chips
          options={(Object.keys(WAY) as (keyof typeof WAY)[]).map(k => [k, WAY[k][0], k] as const)}
          value={v.way}
          onPick={k => {
            v.way = k!;
            formChanged(form);
            update();
          }}
        />
      </div>
      <div className="pair even">
        <SpotField form={form} id="from" label="From" hint="City or airport" />
        <SpotField form={form} id="to" label="To" hint="City or airport" />
      </div>
      <DateField
        label="Day it leaves"
        exact
        single
        empty="Pick the day"
        start={v.leaves_on}
        end={null}
        within={{ start: t.start, end: t.end }}
        onChange={a => {
          // A picked day of arrival stays as many days later.
          if (form.own && v.leaves_on && a)
            form.own = addDays(form.own, Math.round((Date.parse(a) - Date.parse(v.leaves_on)) / 864e5));
          v.leaves_on = a;
          touched();
        }}
      />
      <div className="pair even">
        <TimeField form={form} id="leaves" field="leaves_at" label="Leaves" />
        <TimeField form={form} id="arrives" field="arrives_at" label="Arrives, local time" />
      </div>
      <DateField
        key={`${v.leaves_on} ${arrives}`}
        label="Day it arrives"
        exact
        single
        empty="The same day"
        start={arrives}
        end={null}
        within={{ start: v.leaves_on || t.start, end: v.leaves_on || t.end }}
        onChange={a => {
          form.own = a;
          form.dirty = true;
        }}
      />
      <div className="pair even">
        <PriceField form={form} />
        <TextField form={form} id="number" field="number" label={WAY[v.way][1]} />
      </div>
      <div hidden={v.way === 'car'}>
        <span className="label">Baggage</span>
        <Chips
          options={BAGS}
          value={v.baggage}
          onPick={k => {
            v.baggage = k || '';
            touched();
          }}
          optional
        />
      </div>
      <div>
        <span className="label">Is it booked</span>
        <Chips
          options={[
            ['booked', 'Booked'],
            ['open', 'Not yet'],
            ['none', 'No booking needed'],
          ]}
          value={v.status}
          onPick={k => {
            v.status = k!;
            touched();
          }}
        />
      </div>
      {!more && (
        <button
          type="button"
          className="link"
          onClick={() => {
            flushSync(() => setMore(true));
            document.querySelector<HTMLInputElement>('.more input')!.focus();
          }}
        >
          Add seat, terminal, booking code or a note
        </button>
      )}
      <div className="more" hidden={!more}>
        <div className="pair even">
          <TextField form={form} id="seat" field="seat" label="Seat" />
          <TextField form={form} id="terminal" field="terminal" label="Terminal or platform" />
        </div>
        <TextField form={form} id="code" field="code" label="Booking code" />
        <TextField form={form} id="link" field="link" label="Link" maxLength={2000} inputMode="url" />
        <TextField form={form} id="note" field="notes" label="Note" rows={1} maxLength={5000} />
      </div>
    </PlanFormFrame>
  );
}
