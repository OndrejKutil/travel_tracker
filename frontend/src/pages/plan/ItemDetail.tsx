import { useState } from 'react';
import { flushSync } from 'react-dom';
import { MapsButton } from '../../components/MapsPanel';
import { NativeChange } from '../../components/NativeChange';
import { PlaceSearch } from '../../components/PlaceSearch';
import { clock } from '../../lib/format';
import { forItem } from '../../lib/maps';
import { around, arrange, byTime, entries, flush, patch, placed, remove } from '../../lib/planner/data';
import { refresh, ui } from '../../lib/planner/screen';
import { elevationOf } from '../../lib/spot';
import { toast } from '../../lib/toast';
import type { Item, Place, Trip } from '../../lib/types';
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
  const [moving, setMoving] = useState(false);

  async function put(p: Place) {
    if (p.lat == null) return;
    const old = { lat: x.lat, lon: x.lon, country: x.country, area: x.area, kind: x.kind, elevation: x.elevation };
    const was = placed(x);
    setMoving(false);
    patch(t, x, {
      lat: p.lat,
      lon: p.lon,
      country: p.country,
      area: p.area || '',
      kind: (was || x.kind === 'other') && p.kind !== 'home' ? p.kind || 'other' : x.kind,
      elevation: p.elevation ?? null,
    });
    ui.focus = `place-${itemKey}`;
    refresh(true);
    if (was)
      toast(`${x.title} is now at ${p.city || 'the new place'}`, () => {
        patch(t, x, old);
        refresh(true);
      });
    if (p.kind !== 'peak' || p.elevation != null || !p.osm) return;
    const elevation = await elevationOf(p.osm).catch(() => null);
    if (elevation != null && x.lat === p.lat && x.lon === p.lon) patch(t, x, { elevation });
  }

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
      {(!placed(x) || moving) && (
        <div>
          <label htmlFor="put">Where it is</label>
          <PlaceSearch
            id="put"
            hint={moving ? 'Search for the right place' : 'Search to put it on the map'}
            near={() => around(t, day)}
            choose={p => void put(p)}
          />
        </div>
      )}
      <div className="row left">
        <MapsButton asked={forItem(x)} />
        {placed(x) && (
          <button
            type="button"
            className="pill"
            data-focus={`place-${itemKey}`}
            aria-expanded={moving}
            onClick={() => {
              flushSync(() => setMoving(!moving));
              if (!moving) document.getElementById('put')?.focus();
            }}
          >
            {moving ? 'Keep the place' : 'Change the place'}
          </button>
        )}
        <DayMenu trip={t} itemKey={itemKey} current={day} face="Move to another day" className="pill" />
        <button type="button" className="link danger" onClick={() => remove(t, 'item', x, x.title)}>
          {`Remove ${x.title}`}
        </button>
      </div>
    </div>
  );
}
