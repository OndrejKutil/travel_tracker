/* Ideas in short, for the first page. */
import { ideaSize, ideaWhen } from '../lib/ideas';
import { listing } from '../lib/trips';
import type { Trip } from '../lib/types';

export const IdeaRows = ({ ideas }: { ideas: Trip[] }) => (
  <ul className="rows">
    {ideas.map(t => (
      <li key={t.id}>
        <span className="what">
          <a href={`/trip/${t.id}`}>{t.name}</a>
          <small>
            {[listing(t) !== t.name && listing(t), ideaWhen(t), ideaSize(t)].filter(Boolean).join('. ') ||
              'No date yet'}
          </small>
        </span>
      </li>
    ))}
  </ul>
);
