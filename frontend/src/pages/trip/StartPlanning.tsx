/* An idea gets its dates and becomes a plan, day by day. */
import { useState } from 'react';
import { DateField } from '../../components/DateField';
import { load } from '../../lib/app';
import { rpc } from '../../lib/api';
import { state } from '../../lib/state';
import { toast } from '../../lib/toast';
import { stored, takenDays } from '../../lib/trips';
import type { Trip } from '../../lib/types';

export function StartPlanning({ trip: t }: { trip: Trip }) {
  const [dates, setDates] = useState<[string | null, string | null]>([null, null]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const save = (change: object) =>
    rpc('travel_save_trip', {
      p_id: t.id,
      p: {
        name: t.name,
        notes: t.notes,
        timing: t.timing,
        people: t.people || [],
        cost: t.cost ?? null,
        currency: t.currency || state.profile.currency,
        rating: t.rating ?? null,
        ...change,
        stops: t.stops.map(stored),
        known: t.stops.flatMap(s => s.id ?? []),
      },
    });
  async function go() {
    const [start, end] = dates;
    if (!start) {
      setError('Pick the days first.');
      document.querySelector<HTMLElement>('.start .pick')!.focus();
      return;
    }
    setSaving(true);
    setError('');
    try {
      await save({ idea: false, start, end });
      await load();
      scrollTo(0, 0);
    } catch (x) {
      setSaving(false);
      setError(`Not saved: ${(x as Error).message}`);
      return;
    }
    toast(`${t.name} is now a planned trip`, async () => {
      try {
        await save({ idea: true, start: null, end: null });
        await load();
      } catch (x) {
        toast(`Could not undo: ${(x as Error).message}`);
      }
    });
  }
  return (
    <div className="start">
      <DateField
        label="When are you going?"
        exact
        start={dates[0]}
        end={dates[1]}
        marks={takenDays(t.id)}
        onChange={(a, b) => {
          setDates([a, b]);
          setError('');
        }}
      />
      <p className="bad" role="alert">
        {error}
      </p>
      <button type="button" className="btn" disabled={saving} onClick={() => void go()}>
        Plan this trip
      </button>
      <p className="muted">Opens the planner: days, stays and transport.</p>
    </div>
  );
}
