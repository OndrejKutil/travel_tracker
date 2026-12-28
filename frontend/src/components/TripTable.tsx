import { range } from '../lib/format';
import { ahead, days, listing } from '../lib/trips';
import type { Trip } from '../lib/types';
import { Table } from './Table';

export function TripTable({ trips }: { trips: Trip[] }) {
  return (
    <Table
      heads={[['Trip', 'w28'], ['Places'], ['When', 'w28'], ['Days', 'num w12']]}
      rows={trips.map(t => ({
        href: `/trip/${t.id}`,
        name: t.name,
        cells: [
          listing(t),
          <>
            {ahead(t) && <span className="soon">Planned, </span>}
            {range(t.start, t.end) || 'No date'}
          </>,
          String(days(t) ?? ''),
        ],
      }))}
    />
  );
}
