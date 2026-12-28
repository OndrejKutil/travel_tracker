/* Ideas: everything wanted, to compare and decide on. */
import { useState } from 'react';
import { IdeaList, NoIdeas } from '../components/IdeaList';
import { Menu, type Choice } from '../components/Menu';
import { MONTHS } from '../lib/format';
import { LENGTHS, matching, ORDERS, VERDICTS, type Filter } from '../lib/ideas';
import { ideas, wanted } from '../lib/trips';
import type { Page } from './types';

const START: Filter = { verdict: 'all', month: 0, length: 0, order: 0 };
let last = START; // kept while the page is open, so coming back from an idea shows the same list

function Ideas() {
  const [filter, setFilter] = useState(last);
  const change = (part: Partial<Filter>) => setFilter((last = { ...filter, ...part }));
  const all = ideas();
  const list = matching(all, filter);
  const count = (verdict: Filter['verdict']) => matching(all, { ...filter, verdict }).length;
  const choices = (labels: string[], key: 'month' | 'length' | 'order'): Choice[] =>
    labels.map((label, i) => ({ label, current: filter[key] === i, pick: () => change({ [key]: i }) }));
  const months = ['Any month', ...MONTHS];
  const lengths = ['Any length', ...LENGTHS.map(l => l.label)];
  const orders = ORDERS.map(o => o.label);
  return (
    <section>
      <div className="idea-tools">
        <div className="chips" role="group" aria-label="Decision">
          {VERDICTS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="chip"
              aria-pressed={filter.verdict === key}
              onClick={() => change({ verdict: key })}
            >
              {label} <span className="count">{count(key)}</span>
            </button>
          ))}
        </div>
        <div className="chips">
          <Menu
            className="pill"
            label={`Month: ${months[filter.month]}`}
            face={months[filter.month]}
            items={choices(months, 'month')}
          />
          <Menu
            className="pill"
            label={`Length: ${lengths[filter.length]}`}
            face={lengths[filter.length]}
            items={choices(lengths, 'length')}
          />
          <Menu
            className="pill"
            label={`Order: ${orders[filter.order]}`}
            face={orders[filter.order]}
            items={choices(orders, 'order')}
          />
        </div>
      </div>
      {list.length ? (
        <IdeaList ideas={list} level="h2" decide />
      ) : (
        <p className="muted" role="status">
          No idea fits.{' '}
          <button type="button" className="link" onClick={() => change(START)}>
            Show all ideas
          </button>
        </p>
      )}
    </section>
  );
}

export function ideasPage(): Page {
  return {
    top: (
      <div className="row">
        <h1>Ideas</h1>
        <a className="btn" href="/new-idea">
          Add an idea
        </a>
      </div>
    ),
    map: wanted().length > 0,
    stage: 'after',
    body: ideas().length ? (
      <Ideas />
    ) : (
      <section>
        <NoIdeas />
      </section>
    ),
  };
}
