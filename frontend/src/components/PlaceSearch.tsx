/* Cities come at once from the server; peaks, rivers, sights and the rest follow from OpenStreetMap. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { server } from '../lib/api';
import { searchEverything } from '../lib/photon';
import type { MaybePoint, Place } from '../lib/types';
import { Icon } from './Icon';

interface Props {
  id: string;
  hint: string;
  /** Results near this come first. */
  near?: () => MaybePoint | null | undefined;
  choose: (p: Place) => void;
  /** The accessible name, where there is no visible label. */
  label?: string;
  /** What is typed can be added as it is. */
  free?: boolean;
  /** The field holds a name, typed or picked. */
  keep?: boolean;
  value?: string;
  typed?: (text: string) => void;
}

const SLOW = 2500; // then the server is probably waking up
const PATIENCE = 75000;

export function PlaceSearch({ id, hint, near, choose, label, free, keep, value, typed }: Props) {
  const [found, setFound] = useState<Place[]>([]);
  const [on, setOn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [waking, setWaking] = useState(false);
  const [hidden, setHidden] = useState(true);
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const asked = useRef(0);
  const timers = useRef<{ more?: ReturnType<typeof setTimeout>; slow?: ReturnType<typeof setTimeout> }>({});

  const stopTimers = () => {
    clearTimeout(timers.current.more);
    clearTimeout(timers.current.slow);
  };
  useEffect(() => () => stopTimers(), []);

  function show(q: string) {
    setQuery(q);
    setHidden(q.length < 2);
  }
  /* Forgets what is being looked for. */
  function drop() {
    asked.current++;
    stopTimers();
    setBusy(false);
    setWaking(false);
    setFound([]);
  }
  function clear() {
    drop();
    input.current!.value = '';
    show('');
  }
  function pick(p: Place) {
    const field = input.current!;
    flushSync(clear);
    field.removeAttribute('aria-invalid');
    if (keep) field.value = p.city || p.country_name || '';
    choose(p);
    if (!label) field.focus();
  }
  function withFree(results: Place[]): Place[] {
    if (!free) return results;
    const own: Place = {
      city: input.current!.value.trim(),
      kind: 'other',
      own: true,
      country: null,
      lat: null,
      lon: null,
    };
    return results[0]?.exact ? [...results, own] : [own, ...results];
  }
  const cities = (q: string) =>
    server<Place[]>(`/api/places?q=${encodeURIComponent(q)}`, AbortSignal.timeout(PATIENCE));

  function onInput() {
    const field = input.current!;
    typed?.(field.value);
    field.removeAttribute('aria-invalid');
    stopTimers();
    const n = ++asked.current;
    const q = field.value.trim();
    setOn(0);
    setWaking(false);
    show(q);
    if (q.length < 2) {
      setFound([]);
      setBusy(false);
      return;
    }
    setBusy(q.length > 2);
    timers.current.slow = setTimeout(() => setWaking(true), SLOW);
    const answered = () => {
      if (n !== asked.current) return;
      clearTimeout(timers.current.slow);
      setWaking(false);
    };
    cities(q)
      .then(results => {
        answered();
        if (n === asked.current) setFound(withFree(results));
      })
      .catch(answered);
    if (q.length > 2)
      timers.current.more = setTimeout(async () => {
        try {
          const results = await searchEverything(q, near?.(), AbortSignal.timeout(PATIENCE));
          if (n === asked.current) setFound(withFree(results));
        } catch {
          /* what came first still works */
        }
        answered();
        if (n === asked.current) setBusy(false);
      }, 350);
  }

  // A shorter second answer must not leave the selection past the end.
  const current = Math.min(on, Math.max(0, found.length - 1));

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (found[current]) pick(found[current]);
    } else if (e.key === 'Escape' && input.current!.value) {
      e.stopPropagation();
      if (keep) {
        drop();
        setHidden(true);
      } else clear();
    } else if (found.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const next = (current + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length;
      flushSync(() => setOn(next));
      list.current!.children[next].scrollIntoView({ block: 'nearest' });
    }
  }

  const note = waking
    ? 'Waking up the search, this can take up to a minute…'
    : busy
      ? 'Looking for more…'
      : keep
        ? !found.length && 'Not found on the map. The name stays as you typed it.'
        : !found.length && 'Nothing found. Try another spelling, or find it on the map.';

  return (
    <div className="find">
      <input
        id={id}
        className="field"
        placeholder={hint}
        defaultValue={value ?? ''}
        maxLength={200}
        aria-label={label}
        autoComplete="off"
        role="combobox"
        aria-expanded={!hidden}
        aria-controls={`${id}-results`}
        aria-activedescendant={found.length ? `${id}-${current}` : undefined}
        ref={input}
        onChange={onInput}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (label || keep) setTimeout(() => setHidden(true), 150);
        }}
        onFocus={() => {
          const q = input.current!.value.trim();
          if ((!keep || found.length) && q.length > 1) show(q);
        }}
      />
      <ul className="results" id={`${id}-results`} role="listbox" aria-label="Places" hidden={hidden} ref={list}>
        {found.map((p, i) => (
          <li
            key={i}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === current}
            onPointerDown={e => e.preventDefault()}
            onPointerMove={() => {
              if (current !== i) setOn(i);
            }}
            onClick={() => pick(p)}
          >
            <Icon name={p.own ? 'plus' : p.city ? p.kind || 'other' : 'other'} />
            <span>
              <b>{p.own ? `Add “${p.city}”` : p.city || p.country_name}</b>
              <small>
                {p.own
                  ? 'Without a place on the map'
                  : [p.what && p.what[0].toUpperCase() + p.what.slice(1), p.city && p.area, p.city && p.country_name]
                      .filter(Boolean)
                      .join(', ')}
              </small>
            </span>
          </li>
        ))}
        {query.length > 1 && note && (
          <li className="none" role="presentation">
            {note}
          </li>
        )}
      </ul>
    </div>
  );
}
