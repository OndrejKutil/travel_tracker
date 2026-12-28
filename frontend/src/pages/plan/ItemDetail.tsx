import { useState } from 'react';
import { MapsButton } from '../../components/MapsPanel';
import { NativeChange } from '../../components/NativeChange';
import { PlaceSearch } from '../../components/PlaceSearch';
import { clock } from '../../lib/format';
import { forItem } from '../../lib/maps';
import { around, arrange, byTime, entries, flush, patch, placed, remove } from '../../lib/planner/data';
import { refresh } from '../../lib/planner/screen';
import type { Item, Trip } from '../../lib/types';
import { DayMenu } from './DayMenu';

interface Props {
  trip: Trip;
  day: string;
  itemKey: string;
  item: Item;
}

export function ItemDetail({ trip: t, day, itemKey, item: x }: Props) {
  const [title, setTitle] = useState(x.title);
  const [bad, setBad] = useState('');

  function time(field: HTMLInputElement) {
    const v = clock(field.value);
    if (v === undefined) {
      setBad('Write the time like 9:30.');
      field.setAttribute('aria-invalid', 'true');
      return;
    }
    setBad('');
    field.removeAttribute('aria-invalid');
    field.value = v || '';
    patch(t, x, { at: v });
    if (!v) return;
    const rest = entries(t, day).filter(y => y.key !== itemKey);
    const keys = rest.map(y => y.key);
    keys.splice(byTime(rest, v), 0, itemKey);
    flush();
    void arrange(t, day, keys);
  }
  const flag = (k: 'with_people' | 'physical', label: string) => (
    <button type="button" className="chip" aria-pressed={x[k]} onClick={() => patch(t, x, { [k]: !x[k] })}>
      {label}
    </button>
  );
  return (
    <div className="detail">
      <div className="pair">
        <div>
          <label htmlFor="what">What</label>
          <input
            id="what"
            className="field"
            autoComplete="off"
            maxLength={200}
            value={title}
            onChange={e => {
              setTitle(e.target.value);
              if (e.target.value.trim()) patch(t, x, { title: e.target.value });
            }}
            onBlur={() => {
              if (!title.trim()) setTitle(x.title);
            }}
          />
        </div>
        <div className="short">
          <label htmlFor="at">Time</label>
          <NativeChange
            id="at"
            className="field"
            autoComplete="off"
            inputMode="numeric"
            placeholder="Any time"
            defaultValue={x.at || ''}
            onCommit={time}
          />
        </div>
      </div>
      <p className="bad" role="alert">
        {bad}
      </p>
      <div>
        <label htmlFor="plannote">Note</label>
        <textarea
          id="plannote"
          className="field"
          maxLength={5000}
          rows={1}
          placeholder="Tickets, opening hours…"
          defaultValue={x.notes}
          onChange={e => patch(t, x, { notes: e.target.value })}
        />
      </div>
      <div className="chips">
        {flag('with_people', 'With people')}
        {flag('physical', 'Physical')}
      </div>
      {!placed(x) && (
        <div>
          <label htmlFor="put">Where it is</label>
          <PlaceSearch
            id="put"
            hint="Search to put it on the map"
            near={() => around(t, day)}
            choose={p => {
              if (p.lat == null) return;
              patch(t, x, {
                lat: p.lat,
                lon: p.lon,
                country: p.country,
                area: p.area || '',
                kind: x.kind === 'other' && p.kind !== 'home' ? p.kind : x.kind,
              });
              refresh(true);
            }}
          />
        </div>
      )}
      <div className="row left">
        <MapsButton asked={forItem(x)} />
        <DayMenu trip={t} itemKey={itemKey} current={day} face="Move to another day" className="pill" />
        <button type="button" className="link danger" onClick={() => remove(t, 'item', x, x.title)}>
          {`Remove ${x.title}`}
        </button>
      </div>
    </div>
  );
}
