import type { ReactNode } from 'react';

/** What a screen puts above the map, whether it has a map, and what goes below. */
export interface Page {
  /** Stays the same when only a part of the screen changes with the address. */
  key?: string;
  top: ReactNode;
  body?: ReactNode;
  map?: boolean;
  /** Uses the whole width, and lies under the header. */
  bare?: boolean;
  /** The map beside the content on a wide screen. */
  split?: boolean;
  /** The map fills the window beside a column with the content. On a narrow screen the map comes
      before the heading or after it. */
  stage?: 'before' | 'after';
  /** A form that has the whole screen on a phone. */
  editing?: boolean;
  planning?: 'today' | 'day' | 'all' | 'bookings' | 'lists' | 'diary' | 'form';
}
