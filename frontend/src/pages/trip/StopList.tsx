/* The places of the form, in order: drag or arrow keys to reorder, press one for its details. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { Icon } from '../../components/Icon';
import { metres, range } from '../../lib/format';
import { changed } from '../../lib/draft';
import { map } from '../../lib/map';
import { drawMap } from '../../lib/mapView';
import { sortable } from '../../lib/sort';
import { uidOf } from '../../lib/store';
import { toast } from '../../lib/toast';
import { stopName, where } from '../../lib/trips';
import type { Draft, Point, Stop } from '../../lib/types';
import { StopDetail } from './StopDetail';

export function StopList({ draft }: { draft: Draft }) {
  const [open, setOpen] = useState<Stop | null>(null);
  const [said, setSaid] = useState('');
  const list = useRef<HTMLOListElement>(null);

  function reorder(from: number, to: number) {
    if (from === to) return;
    const [s] = draft.stops.splice(from, 1);
    draft.stops.splice(to, 0, s);
    flushSync(() => setSaid(`${stopName(s)} is now ${to + 1} of ${draft.stops.length}`));
    changed();
    drawMap(false);
  }
  const latest = useRef(reorder);
  latest.current = reorder;
  useEffect(
    () =>
      sortable(list.current!, { row: '.stop-row', handle: '.grip', onDone: (from, to) => latest.current(from, to) }),
    [],
  );

  const item = (i: number) => list.current!.children[i];
  function arrows(e: KeyboardEvent, i: number) {
    const to = i + (({ ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[e.key] || 0);
    if (to === i) return;
    e.preventDefault();
    if (to < 0 || to >= draft.stops.length) return;
    reorder(i, to);
    item(to).querySelector<HTMLElement>('.grip')!.focus();
  }
  function toggle(s: Stop, i: number) {
    const next = s === open ? null : s;
    flushSync(() => setOpen(next));
    item(i).querySelector<HTMLElement>('.stop-head')!.focus();
    if (next && s.lat != null) map.focus({ points: [s as Stop & Point], most: s.kind === 'city' ? 10 : 12 });
  }
  function drop(s: Stop) {
    const i = draft.stops.indexOf(s);
    draft.stops.splice(i, 1);
    flushSync(() => setOpen(null));
    changed();
    drawMap(true);
    toast(`Removed ${stopName(s)}`, () => {
      if (!list.current?.isConnected) return;
      draft.stops.splice(Math.min(i, draft.stops.length), 0, s);
      changed();
      drawMap(true);
    });
    const next = item(Math.min(i, draft.stops.length - 1))?.querySelector<HTMLElement>('.stop-head');
    (next || document.getElementById('place'))?.focus();
  }

  return (
    <>
      <ol className="stops" ref={list}>
        {draft.stops.map((s, i) => (
          <li key={uidOf(s)}>
            <div className="stop-row">
              {draft.stops.length > 1 && (
                <button
                  type="button"
                  className="grip"
                  title="Drag to reorder"
                  aria-label={`Move ${stopName(s)}, ${i + 1} of ${draft.stops.length}, with the arrow keys`}
                  onKeyDown={e => arrows(e, i)}
                >
                  <Icon name="dots" />
                </button>
              )}
              <button type="button" className="stop-head" aria-expanded={s === open} onClick={() => toggle(s, i)}>
                <span className="badge">
                  <Icon name={s.city ? s.kind : 'other'} />
                </span>
                <span>
                  <b>{stopName(s)}</b>
                  <small>
                    {[s.elevation != null && metres(s.elevation), where(s), range(s.arrived, s.left, true)]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </span>
                <Icon name="down" />
              </button>
            </div>
            {s === open && <StopDetail draft={draft} stop={s} onRemove={() => drop(s)} />}
          </li>
        ))}
      </ol>
      <p className="unseen" role="status">
        {said}
      </p>
    </>
  );
}
