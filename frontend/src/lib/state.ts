/* What the page knows. Read it in components, change it in lib/, then call update(). */
import { storage } from './storage';
import type { Calendar, Draft, Home, Place, Profile, Stop, Trip } from './types';

export type ViewName =
  | 'home'
  | 'trips'
  | 'places'
  | 'ideas'
  | 'calendar'
  | 'country'
  | 'countries'
  | 'region'
  | 'trip'
  | 'edit'
  | 'profile'
  | 'claude'
  | 'privacy'
  | 'terms'
  | 'sources'
  | 'shared'
  | 'missing';
export interface View {
  name: ViewName;
  /** A trip id, a country code, a region id, a tab of the places page or the end of a shared link. */
  id?: number | string | null;
  sub?: string;
  arg?: string;
}

export const state = {
  trips: null as Trip[] | null,
  home: null as Home | null,
  calendar: { country: null, holidays: [], dates: [] } as Calendar,
  profile: { name: '', currency: 'CZK' } as Profile,
  /** Set when the database could not be reached; `at` is when the shown copy was saved. */
  stale: null as { at?: number; why: string; offline?: boolean } | null,
  year: '',
  scope: (storage.get<string>('travel.scope') === 'local' ? 'local' : 'abroad') as 'local' | 'abroad',
  view: { name: 'home' } as View,
  /** The trip being edited. */
  draft: null as Draft | null,
  /** The same trip for the form on screen, which stays while it is being saved. */
  form: null as Draft | null,
  /** Places chosen on another screen, added to the form that opens next. */
  waiting: null as Stop[] | null,
  /** Dates chosen in the calendar, for the trip form that opens next. */
  dates: null as [start: string, end: string] | null,
  /** What is selected on the map. */
  spot: null as Place | null,
  countries: {} as Record<string, string>,
  /** Came from a password reset mail. */
  recovery: false,
  linkExpired: false,
  /** The session ran out, so the sign-in page says why it is there. */
  expired: false,
  email: '', // typed on one sign-in screen, filled in on the next
  /** Bumped when a form is made anew, so it starts from fresh values. */
  generation: 0,
  /** Bumped when data arrives, so fields that keep their own text show it. */
  dataVersion: 0,
};
