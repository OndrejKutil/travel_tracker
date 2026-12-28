/* Countries, regions and places: in two columns when there are many, read down and then across. */
import type { ReactNode } from 'react';

export interface PlaceRow {
  key: string;
  /** Without one the name is only text. */
  href?: string | null;
  name: string;
  about: string;
  side?: ReactNode;
  small?: string;
}

export const PlaceRows = ({ rows }: { rows: PlaceRow[] }) => (
  <ul className={rows.length > 6 ? 'rows columns' : 'rows few'}>
    {rows.map(r => (
      <li key={r.key}>
        <span className="what">
          {r.href ? <a href={r.href}>{r.name}</a> : <span className="muted">{r.name}</span>}
          <small>{r.about}</small>
        </span>
        <span className="when">
          {r.side}
          {r.small && <small>{r.small}</small>}
        </span>
      </li>
    ))}
  </ul>
);
