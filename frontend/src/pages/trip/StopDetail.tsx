import { useState } from 'react';
import { Chips } from '../../components/Chips';
import { DateField } from '../../components/DateField';
import { Icon } from '../../components/Icon';
import { uniq } from '../../lib/format';
import { changed } from '../../lib/draft';
import { map } from '../../lib/map';
import { drawMap } from '../../lib/mapView';
import { countryName, KIND_LIST, KINDS, stopName, WAYS } from '../../lib/trips';
import type { Draft, Stop, Way } from '../../lib/types';

export function StopDetail({ draft, stop: s, onRemove }: { draft: Draft; stop: Stop; onRemove: () => void }) {
  const [height, setHeight] = useState<string | null>(null);
  const change = (part: Partial<Stop>, redraw = false) => {
    Object.assign(s, part);
    changed();
    if (redraw) drawMap(false);
  };
  const onBorder = ['peak', 'nature', 'sight', 'other'].includes(s.kind) ? map.sides(s) : [];
  const [sides] = useState(() => uniq([s.country, ...onBorder]));
  const { idea } = draft;
  return (
    <div className="stop">
      {!idea && (
        <DateField
          label="When you were there"
          start={s.arrived}
          end={s.left}
          within={{ start: draft.start, end: draft.end }}
          onChange={(a, b) => change({ arrived: a, left: b })}
        />
      )}
      {s.city && (
        <div>
          <span className="label">What it is</span>
          <Chips
            options={KIND_LIST.map(k => [k, KINDS[k][0], k] as const)}
            value={s.kind}
            onPick={k => change(k === 'peak' ? { kind: k } : { kind: k!, elevation: null }, true)}
          />
        </div>
      )}
      {sides.length > 1 && (
        <div>
          <span className="label">On the border, counts as</span>
          <Chips
            options={sides.map(c => [c, countryName(c)] as const)}
            value={s.country}
            onPick={c => change({ country: c! }, true)}
          />
        </div>
      )}
      {s.kind === 'peak' && s.city && (
        <div className="short">
          <label htmlFor="height">Height in metres</label>
          <input
            className="field"
            id="height"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Metres"
            value={height ?? s.elevation ?? ''}
            onChange={e => {
              const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
              setHeight(e.target.value);
              change({ elevation: n < 9000 ? n : null });
            }}
          />
        </div>
      )}
      {!idea && (
        <div>
          <span className="label">How you got there</span>
          <Chips
            options={(Object.keys(WAYS) as Way[]).map(k => [k, WAYS[k]] as const)}
            value={s.arrived_by}
            onPick={k => change({ arrived_by: k }, true)}
            optional
          />
        </div>
      )}
      <div>
        <label htmlFor="stopnote">Note</label>
        <textarea
          className="field"
          id="stopnote"
          maxLength={5000}
          rows={1}
          value={s.notes || ''}
          onChange={e => change({ notes: e.target.value })}
        />
      </div>
      {!idea && (
        <div>
          <button
            type="button"
            className="chip"
            aria-pressed={!!s.favourite}
            onClick={() => change({ favourite: !s.favourite })}
          >
            <Icon name="star" />
            Favourite
          </button>
        </div>
      )}
      <div className="row">
        <button type="button" className="link danger" onClick={onRemove}>{`Remove ${stopName(s)}`}</button>
      </div>
    </div>
  );
}
