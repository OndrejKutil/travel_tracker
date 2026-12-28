import { Chips } from '../../components/Chips';
import { DateField } from '../../components/DateField';
import { formChanged, type PlanForm } from '../../lib/planner/forms';
import { update } from '../../lib/store';
import { OnMap, PlanFormFrame, PriceField, SpotField, TextField, TimeField } from './FormParts';

export function StayForm({ form }: { form: Extract<PlanForm, { type: 'stay' }> }) {
  const { v, t } = form;
  return (
    <PlanFormFrame form={form}>
      <TextField form={form} id="name" field="name" label="Name" placeholder="Hostel, flat, a friend’s place" />
      <div>
        <SpotField form={form} id="where" label="Where it is" hint="Hotel name, street area or town" />
        <OnMap />
      </div>
      <DateField
        label="Nights, from check in to check out"
        exact
        start={v.check_in}
        end={v.check_out}
        within={{ start: t.start, end: t.end }}
        onChange={(a, b) => {
          v.check_in = a;
          v.check_out = b;
          formChanged(form);
        }}
      />
      <div>
        <span className="label">Is it booked</span>
        <Chips
          options={[
            ['booked', 'Booked'],
            ['chosen', 'Chosen, not booked'],
            ['option', 'Only comparing'],
          ]}
          value={v.status}
          onPick={k => {
            v.status = k!;
            formChanged(form);
            update();
          }}
        />
      </div>
      <div className="pair even">
        <PriceField form={form} />
        <TimeField form={form} id="in" field="check_in_at" label="Check in from" />
      </div>
      <DateField
        label="Free to cancel until"
        exact
        single
        empty="No date"
        start={v.cancel_by}
        end={null}
        onChange={a => {
          v.cancel_by = a;
          form.dirty = true;
        }}
      />
      <TextField
        form={form}
        id="link"
        field="link"
        label="Link"
        maxLength={2000}
        placeholder="Paste it from Booking or anywhere"
        inputMode="url"
      />
      <TextField
        form={form}
        id="note"
        field="notes"
        label="Note"
        rows={1}
        maxLength={5000}
        placeholder="Booking code, door code, where the key is"
      />
    </PlanFormFrame>
  );
}
