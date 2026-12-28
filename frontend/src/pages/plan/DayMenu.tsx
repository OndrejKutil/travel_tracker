/* "Move to another day", or add something not planned yet to one. */
import type { ReactNode } from 'react';
import { Menu, type Choice } from '../../components/Menu';
import { nice } from '../../lib/format';
import { addItem, daysOf, focusAfter, move } from '../../lib/planner/data';
import { ui } from '../../lib/planner/screen';
import type { Trip } from '../../lib/types';

export function pickDay(t: Trip, key: string, day: string | null) {
  if (key.startsWith('stop:'))
    return void addItem(
      t,
      day,
      t.stops.find(s => s.id === +key.slice(5))!,
      true,
    );
  ui.open = null;
  focusAfter(t, key);
  move(t, key, day, null);
}

interface Props {
  trip: Trip;
  itemKey: string;
  current: string | null;
  face: ReactNode;
  className: string;
  label?: string;
}

export function DayMenu({ trip, itemKey, current, face, className, label }: Props) {
  const items: (Choice | '-')[] = [
    ...daysOf(trip)
      .filter(d => d !== current)
      .map(d => ({ label: nice(d), pick: () => pickDay(trip, itemKey, d) })),
    ...(current ? ['-' as const, { label: 'Not planned yet', pick: () => pickDay(trip, itemKey, null) }] : []),
  ];
  return <Menu face={face} items={items} className={className} label={label} />;
}
