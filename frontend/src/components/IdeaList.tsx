import { Months } from './Months';
import { ideaSize } from '../lib/ideas';
import { listing } from '../lib/trips';
import type { Trip } from '../lib/types';

interface Props {
  ideas: Trip[];
  level?: 'h2' | 'h3';
}

export function IdeaList({ ideas, level: Heading = 'h3' }: Props) {
  return (
    <ul className="ideas">
      {ideas.map(t => (
        <li key={t.id}>
          <Heading className="h3">
            <a href={`/trip/${t.id}`}>{t.name}</a>
          </Heading>
          {ideaSize(t) && <p className="size">{ideaSize(t)}</p>}
          <Months good={t.months} />
          {t.timing && <p>{t.timing}</p>}
          {listing(t) !== t.name && <p>{listing(t)}</p>}
          {t.notes && <p className="note">{t.notes}</p>}
          <div className="row">
            <a className="link" href={`/plan/${t.id}`}>
              Plan this trip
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
