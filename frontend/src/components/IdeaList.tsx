import { listing } from '../lib/trips';
import type { Trip } from '../lib/types';

export function IdeaList({ ideas, level: Heading = 'h3' }: { ideas: Trip[]; level?: 'h2' | 'h3' }) {
  return (
    <ul className="ideas">
      {ideas.map(t => (
        <li key={t.id}>
          <Heading className="h3">{t.name}</Heading>
          <p>
            {listing(t)}
            {t.timing && <br />}
            {t.timing}
          </p>
          {t.notes && <p>{t.notes}</p>}
          <div className="row">
            <a className="link" href={`#plan/${t.id}`}>
              Plan this trip
            </a>
            <a className="link" href={`#trip/${t.id}`}>
              Open
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}

export const NoIdeas = () => (
  <p className="muted">Nothing here yet. Note down a place you would like to see, even without a date.</p>
);
