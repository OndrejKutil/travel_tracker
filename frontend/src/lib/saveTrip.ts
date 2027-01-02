/* Saving and deleting the trip in the form. */
import { go, here, swap } from './address';
import { load } from './app';
import { rpc, SignedOut } from './api';
import { addDays, plural } from './format';
import { planner } from './planner/screen';
import { state } from './state';
import { toast } from './toast';
import { scoped, setScope, stored } from './trips';
import { dropForm } from './unfinished';
import type { Draft } from './types';

/** `placeholder` is the name it gets when none was typed. Returns what went wrong. */
export async function saveTrip(draft: Draft, id: number | null, placeholder: string): Promise<string | null> {
  const address = here();
  if (!draft.idea && !draft.start) {
    // The places say when it was.
    const known = draft.stops
      .flatMap(s => [s.arrived, s.left])
      .filter((d): d is string => !!d)
      .sort();
    if (known.length && new Set(known.map(k => k.length)).size === 1) {
      draft.start = known[0];
      draft.end = known.at(-1) === known[0] ? null : known.at(-1)!;
    }
  }
  try {
    const savedId = await rpc<number>('travel_save_trip', {
      p_id: id,
      p: {
        name: draft.name.trim() || placeholder,
        start: draft.start,
        end: draft.end,
        notes: draft.notes,
        idea: draft.idea,
        timing: draft.timing,
        people: draft.people,
        cost: draft.cost,
        currency: draft.currency,
        rating: draft.rating,
        verdict: draft.verdict,
        length_days: draft.length_days,
        months: draft.months,
        stops: draft.stops.map(stored),
        known: draft.known,
      },
    });
    dropForm(address);
    const old = state.trips!.find(t => t.id === savedId);
    const { start, end } = draft;
    state.draft = null;
    await load(false);
    const saved = state.trips!.find(t => t.id === savedId); // show the side of the switch the new trip is on
    if (saved && !saved.idea && !scoped([saved]).length) setScope(state.scope === 'local' ? 'abroad' : 'local');
    // The whole trip moved by some days: the plan moves with it.
    const exact = !!old && [old.start, old.end, start, end].every(d => d?.length === 10);
    const by = exact ? Math.round((Date.parse(start!) - Date.parse(old.start!)) / 864e5) : 0;
    if (by && addDays(old!.end!, by) === end && planner.planned(saved!)) {
      const move = (): Promise<void> =>
        planner.shift(saved!, by).then(
          () => toast(`The plan moved by ${plural(Math.abs(by), 'day')} too. Stays and transport keep their dates.`),
          () => toast('The trip is saved, but its plan did not move.', () => void move(), 'Try again'),
        );
      await move();
    }
    swap(`/trip/${savedId}`);
    return null;
  } catch (x) {
    return x instanceof SignedOut
      ? 'You were signed out. Open this page in a new tab, sign in, then save again.'
      : `Not saved: ${(x as Error).message}`;
  }
}

export async function deleteTrip(draft: Draft, id: number): Promise<string | null> {
  const title = draft.name;
  const mark = (gone: boolean) => rpc('travel_set_deleted', { p_trips: [id], p_stops: [], p_deleted: gone });
  try {
    await mark(true);
  } catch (x) {
    return `Not deleted: ${(x as Error).message}`;
  }
  dropForm(here());
  state.draft = null;
  await load(false);
  swap(draft.idea ? '/ideas' : '/trips');
  toast(`Deleted ${title}`, async () => {
    try {
      await mark(false);
      await load(false);
      go(`/trip/${id}`);
    } catch (x) {
      toast(`Could not undo: ${(x as Error).message}`);
    }
  });
  return null;
}
