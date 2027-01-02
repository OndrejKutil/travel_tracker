/* What each address shows. The addresses themselves are in address.ts. */
import { here } from './address';
import { state, type ViewName } from './state';
import { today } from './format';
import { map } from './map';
import type { PlanForm } from './planner/forms';
import { regionEver, visitedEver } from './trips';
import type { Draft, Trip } from './types';
import { keepForm, keptForm } from './unfinished';

const draftOf = (t: Trip): Draft => ({
  name: t.name,
  start: t.start,
  end: t.end,
  notes: t.notes,
  timing: t.timing,
  people: [...(t.people || [])],
  cost: t.cost ?? null,
  currency: t.currency || state.profile.currency,
  rating: t.rating ?? null,
  idea: t.idea,
  verdict: t.verdict ?? null,
  length_days: t.length_days ?? null,
  months: [...(t.months || [])],
  stops: t.stops.map(s => ({ ...s })),
  known: t.stops.flatMap(s => s.id ?? []),
});

/** A form left with changes, so that Undo can bring it back at its address. */
interface Left {
  address: string;
  draft: Draft | null;
  form: PlanForm | null;
}
let kept: Left | null = null;
export const left = {
  keep(it: Left) {
    kept = it;
  },
  take<K extends 'draft' | 'form'>(what: K): Left[K] | null {
    if (here() !== kept?.address) return null;
    const it = kept[what];
    if (it) kept = null;
    return it;
  },
};

/** What was typed before the page closed. Places that were deleted meanwhile are left out, new ones are added. */
function restored(fresh: Draft): Draft | null {
  const kept = keptForm(here());
  if (!kept) return null;
  const now = new Set(fresh.stops.map(s => s.id));
  const known = new Set(kept.known);
  const stops = [
    ...kept.stops.filter(s => s.id == null || now.has(s.id)),
    ...fresh.stops.filter(s => !known.has(s.id!)),
  ];
  return { ...kept, stops, known: fresh.known, dirty: false, kept: true };
}

/** Signed-in people may still have one of these in the address. */
const HOME = ['', 'signin', 'signup', 'reset'];

export function route() {
  const [name, id, sub, arg] = here().slice(1).split('/');
  state.draft = null;
  const trip = state.trips?.find(t => t.id === +id);
  if (name === 'shared') state.view = { name, id };
  else if (name === 'calendar') state.view = { name, id, sub };
  else if (name === 'region' && state.trips && (!map.regions().length || regionEver(id))) state.view = { name, id };
  else if (name === 'country' && visitedEver(id)) state.view = { name, id };
  else if (name === 'trip' && trip) state.view = { name, id: trip.id, sub: trip.idea ? undefined : sub, arg };
  else if (name === 'new-countries' && state.trips) state.view = { name: 'countries' };
  else if (name === 'plan' && trip) state.view = { name: 'trip', id: trip.id };
  else if (name === 'edit' && trip) {
    state.view = { name: 'edit', id: trip.id };
    state.draft = draftOf(trip);
  } else if (['new', 'new-idea', 'new-day'].includes(name) && state.trips) {
    state.view = { name: 'edit', id: null };
    state.draft = {
      name: '',
      start: name === 'new-day' ? today() : null,
      end: null,
      quick: name === 'new-day',
      notes: '',
      timing: '',
      people: [],
      cost: null,
      currency: state.profile.currency,
      rating: null,
      idea: name === 'new-idea',
      verdict: null,
      length_days: null,
      months: [],
      stops: [],
    };
  } else {
    const plain = ['trips', 'places', 'ideas', 'profile', 'claude', 'privacy', 'terms', 'sources'].includes(name)
      ? name
      : HOME.includes(name)
        ? 'home'
        : 'missing';
    state.view = {
      name: (name === 'countries' ? 'places' : plain) as ViewName,
      id: name === 'places' ? id : undefined,
    };
  }
  const fresh = state.draft as Draft | null;
  if (fresh) state.draft = left.take('draft') ?? restored(fresh) ?? fresh;
  state.form = state.draft ?? (state.view.name === 'edit' ? state.form : null);
  if (state.draft && state.dates) {
    [state.draft.start, state.draft.end] = state.dates;
    state.draft.dirty = true;
    state.dates = null;
  }
  if (state.draft && state.waiting) {
    state.draft.stops.push(...state.waiting);
    state.draft.dirty = true;
    state.waiting = null;
  }
  if (state.draft?.dirty) keepForm(here(), state.draft);
}

/** The address that is on screen, to remember where each one was scrolled. */
export const nav = { here: here() };
