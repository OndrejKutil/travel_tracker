/* Hash routes: #, #trips, #places/peak, #ideas, #country/IT, #region/x, #trip/12/day/2027-04-18,
   #plan/12, #edit/12, #new, #new-idea, #new-day, #profile, #claude. */
import { state, type ViewName } from './state';
import { today } from './format';
import { regionVisits, visits } from './trips';
import { toast } from './toast';
import type { Draft, Trip } from './types';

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
});

export function route() {
  const [name, id, sub, arg] = location.hash.slice(1).split('/');
  if (state.draft?.dirty) toast('Your changes were not saved');
  state.draft = null;
  const trip = state.trips?.find(t => t.id === +id);
  if (name === 'region' && state.trips && regionVisits(id).length) state.view = { name, id };
  else if (name === 'country' && visits(id).length) state.view = { name, id };
  else if (name === 'trip' && trip) state.view = { name, id: trip.id, sub: trip.idea ? undefined : sub, arg };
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
    const plain = ['trips', 'places', 'ideas', 'profile', 'claude'].includes(name) ? name : 'home';
    state.view = {
      name: (name === 'countries' ? 'places' : plain) as ViewName,
      id: name === 'places' ? id : undefined,
    };
  }
  state.form = state.draft ?? (state.view.name === 'edit' ? state.form : null);
  if (state.draft && state.waiting) {
    state.draft.stops.push(...state.waiting);
    state.draft.dirty = true;
    state.waiting = null;
  }
}

/** The address that is on screen, to remember where each one was scrolled. */
export const nav = { here: location.hash };
