/* What the database hands over (public.travel_* functions) and what the page works with. */

export type Kind = 'city' | 'peak' | 'nature' | 'sight' | 'food' | 'stay' | 'other';
export type Verdict = 'yes' | 'later' | 'no';
export type Way = 'plane' | 'train' | 'bus' | 'car' | 'boat' | 'bike' | 'foot';

export interface Point {
  lat: number;
  lon: number;
}
export interface MaybePoint {
  lat?: number | null;
  lon?: number | null;
}

export interface Stop {
  id?: number;
  country: string;
  city: string | null;
  lat: number | null;
  lon: number | null;
  kind: Kind;
  area: string;
  elevation: number | null;
  arrived_by: Way | null;
  favourite: boolean;
  arrived: string | null;
  left: string | null;
  notes: string;
  /** Only while a new stop is in the form: lets the server look up a peak's height. */
  osm?: string | null;
}

export interface TripFields {
  name: string;
  /** 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD', as precise as known. */
  start: string | null;
  end: string | null;
  notes: string;
  idea: boolean;
  timing: string;
  people: string[];
  cost: number | null;
  currency: string;
  rating: number | null;
  /** For ideas: is it a yes, how long, and the good months (1 to 12). */
  verdict?: Verdict | null;
  length_days?: number | null;
  months?: number[];
  stops: Stop[];
}

export interface Trip extends TripFields {
  id: number;
}

export interface Draft extends TripFields {
  quick?: boolean;
  dirty?: boolean;
  /** Left from a page that closed before it was saved. */
  kept?: boolean;
  /** The places it had when the form opened: only those can be removed by saving. */
  known?: number[];
}

export interface Home extends Point {
  name: string;
  country: string;
}

export interface Item {
  id: number;
  day: string | null;
  position: number;
  title: string;
  kind: Kind;
  country: string | null;
  area: string;
  lat: number | null;
  lon: number | null;
  elevation: number | null;
  at: string | null;
  notes: string;
  with_people: boolean;
  physical: boolean;
}

export interface Stay {
  id: number;
  name: string;
  status: 'booked' | 'chosen' | 'option';
  check_in: string;
  check_out: string;
  check_in_at: string | null;
  place: string;
  lat: number | null;
  lon: number | null;
  price: number | null;
  currency: string;
  cancel_by: string | null;
  link: string;
  notes: string;
}

export interface Transport {
  id: number;
  position: number;
  way: Exclude<Way, 'bike' | 'foot'>;
  status: 'booked' | 'open' | 'none';
  from_name: string;
  from_lat: number | null;
  from_lon: number | null;
  to_name: string;
  to_lat: number | null;
  to_lon: number | null;
  leaves_on: string;
  leaves_at: string | null;
  arrives_on: string | null;
  arrives_at: string | null;
  price: number | null;
  currency: string;
  number: string;
  baggage: string;
  seat: string;
  terminal: string;
  code: string;
  link: string;
  notes: string;
}

export interface Plan {
  items: Item[];
  stays: Stay[];
  transport: Transport[];
}
export type PlanRow = Plan & { trip: number };

/** A to-do or packing row; without a trip it belongs to the user's own packing list. */
export interface ListItem {
  id: number;
  trip: number | null;
  list: 'todo' | 'packing';
  title: string;
  done: boolean;
  due: string | null;
}

/** What was written about one day of a trip. */
export interface DiaryDay {
  trip: number;
  day: string;
  text: string;
}

export interface Profile {
  name: string;
  currency: string;
}

export interface Holiday {
  day: string;
  name: string;
}
/** Good dates to go away: all the free days from start to end, and those that have to be taken off work. */
export interface BestDates {
  id: number;
  start: string;
  end: string;
  off: string[];
  note: string;
}
export interface Calendar {
  /** Whose holidays: the chosen country, or the one of the home. */
  country: string | null;
  holidays: Holiday[];
  dates: BestDates[];
}

/** An answer of the place search, or a spot selected on the map. */
export interface Place {
  city: string | null;
  country: string | null;
  country_name?: string;
  lat: number | null;
  lon: number | null;
  kind?: Kind | 'home';
  what?: string;
  area?: string;
  elevation?: number | null;
  osm?: string | null;
  notes?: string;
  exact?: boolean;
  /** "Add as typed": a name without a place on the map. */
  own?: boolean;
}
