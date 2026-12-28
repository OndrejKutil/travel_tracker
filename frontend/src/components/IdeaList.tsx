import { decide, ideaSize, ideaWhen } from '../lib/ideas';
import { listing } from '../lib/trips';
import type { Trip, Verdict } from '../lib/types';

const ANSWERS: [Verdict, string][] = [
  ['yes', 'Yes'],
  ['later', 'Later'],
  ['no', 'No'],
];

export function Decision({ trip }: { trip: Trip }) {
  return (
    <div className="seg decision" role="group" aria-label={`Do you want to go: ${trip.name}`}>
      {ANSWERS.map(([key, text]) => (
        <button
          key={key}
          type="button"
          data-answer={key}
          aria-pressed={trip.verdict === key}
          onClick={() => void decide(trip, key)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

interface Props {
  ideas: Trip[];
  level?: 'h2' | 'h3';
  /** With the yes, later and no buttons. */
  decide?: boolean;
}

export function IdeaList({ ideas, level: Heading = 'h3', decide }: Props) {
  return (
    <ul className="ideas">
      {ideas.map(t => (
        <li key={t.id} data-verdict={t.verdict || undefined}>
          <Heading className="h3">
            <a href={`/trip/${t.id}`}>{t.name}</a>
          </Heading>
          {ideaSize(t) && <p className="size">{ideaSize(t)}</p>}
          {ideaWhen(t) && <p>{ideaWhen(t)}</p>}
          {listing(t) !== t.name && <p>{listing(t)}</p>}
          {t.notes && <p className="note">{t.notes}</p>}
          <div className="row">
            {decide && <Decision trip={t} />}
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
