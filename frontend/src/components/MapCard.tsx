/* What can be done with a place selected on the map. */
import { go } from '../lib/address';
import { useState } from 'react';
import { setFull, setHome } from '../lib/app';
import { addStop } from '../lib/draft';
import { planner } from '../lib/planner/screen';
import { aboutPlace, closeCard } from '../lib/spot';
import { state } from '../lib/state';
import { update } from '../lib/store';
import { toast } from '../lib/toast';
import { openIdeas, KIND_LIST, KINDS, newStop, real } from '../lib/trips';
import type { Kind, Place, Stop } from '../lib/types';
import { Chips } from './Chips';
import { Icon } from './Icon';
import { Menu, type Choice } from './Menu';

export function MapCard({ spot }: { spot: Place }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const unnamed = !spot.city;

  if (spot.kind === 'home')
    return (
      <>
        <h3>
          <Icon name="home" />
          {spot.city}
        </h3>
        <p className="muted">{aboutPlace(spot)}</p>
        <div className="row">
          <button type="button" className="link danger" onClick={() => void setHome(null)}>
            Remove home
          </button>
          <button type="button" className="link" onClick={() => closeCard()}>
            Close
          </button>
        </div>
      </>
    );

  function ready(): Stop | null {
    const title = unnamed ? name.trim() : spot.city!;
    if (!title) {
      setError('Give the place a name.');
      document.getElementById('spotname')!.focus();
      return null;
    }
    if (!spot.country) {
      setError('That is the sea. Select a spot on land.');
      return null;
    }
    return newStop({ ...spot, city: title });
  }
  /* The place goes along to the form that opens. */
  function send(to: string) {
    const s = ready();
    if (!s) return;
    state.waiting = [s];
    setFull(false);
    closeCard();
    go(`/${to}`);
  }
  function act(then: (s: Stop) => void) {
    const s = ready();
    if (!s) return;
    closeCard();
    setFull(false);
    then(s);
  }

  const planning = !state.draft && planner.actions();
  const recent = real().slice(0, 6);
  const more = openIdeas().slice(0, 6);
  const targets: (Choice | '-')[] = [
    { label: 'New trip', pick: () => send('new') },
    { label: 'New idea', pick: () => send('new-idea') },
    ...(recent.length ? ['-' as const] : []),
    ...recent.map(t => ({ label: t.name, pick: () => send(`edit/${t.id}`) })),
    ...(more.length ? ['-' as const] : []),
    ...more.map(t => ({ label: `Idea: ${t.name}`, pick: () => send(`edit/${t.id}`) })),
  ];
  return (
    <>
      {unnamed ? (
        <div>
          <label htmlFor="spotname">Name this spot</label>
          <input
            className="field"
            id="spotname"
            maxLength={200}
            autoComplete="off"
            placeholder="What is here?"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </div>
      ) : (
        <h3>
          <Icon name={spot.kind || 'other'} />
          {spot.city}
        </h3>
      )}
      <p className="muted">{aboutPlace(spot)}</p>
      {unnamed && (
        <Chips
          options={KIND_LIST.map(k => [k, KINDS[k][0], k] as const)}
          value={spot.kind}
          onPick={k => {
            spot.kind = k as Kind;
            update();
          }}
        />
      )}
      <p className="bad" role="alert">
        {error}
      </p>
      <div className="row">
        {planning ? (
          planning.map(([label, then], i) => (
            <button
              key={label}
              type="button"
              className={i ? 'pill' : 'btn'}
              onClick={() => act(s => then({ ...s, osm: spot.osm }))}
            >
              {label}
            </button>
          ))
        ) : state.draft ? (
          <button
            type="button"
            className="btn"
            onClick={() =>
              act(s => {
                void addStop(s);
                toast(`Added ${s.city}`);
              })
            }
          >
            {state.draft.idea ? 'Add to this idea' : 'Add to this trip'}
          </button>
        ) : (
          <Menu face="Add to a trip" items={targets} className="btn" />
        )}
        {!state.draft && !planning && (
          <button
            type="button"
            className="link"
            onClick={() => {
              const s = ready();
              if (s) void setHome({ name: s.city!, country: s.country, lat: s.lat!, lon: s.lon! });
            }}
          >
            This is my home
          </button>
        )}
        <button type="button" className="link" onClick={() => closeCard()}>
          Close
        </button>
      </div>
    </>
  );
}
