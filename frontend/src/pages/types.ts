import type { ReactNode } from 'react';

/** What a screen puts above the map, whether it has a map, and what goes below. */
export interface Page {
  top: ReactNode;
  body?: ReactNode;
  map?: boolean;
  /** The map beside the content on a wide screen. */
  split?: boolean;
  /** A form that has the whole screen on a phone. */
  editing?: boolean;
  planning?: 'day' | 'all' | 'bookings' | 'form';
}
