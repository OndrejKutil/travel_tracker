import type { ReactNode } from 'react';

/** What a screen puts above the map, whether it has a map, and what goes below. */
export interface Page {
  top: ReactNode;
  body?: ReactNode;
  map?: boolean;
  /** Uses the whole width, and lies under the header. */
  bare?: boolean;
  /** The map beside the content on a wide screen. */
  split?: boolean;
  /** A form that has the whole screen on a phone. */
  editing?: boolean;
  planning?: 'today' | 'day' | 'all' | 'bookings' | 'lists' | 'diary' | 'form';
}
