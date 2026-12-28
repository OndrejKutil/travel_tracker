/* What is wanted but has no day yet. */
import { Icon } from '../../components/Icon';
import { dow } from '../../lib/format';
import { daysOf, entries, offered, planOf, remove } from '../../lib/planner/data';
import { refresh, ui } from '../../lib/planner/screen';
import type { Item, Trip } from '../../lib/types';
import { AddField } from './AddField';
import { DayMenu, pickDay } from './DayMenu';

interface Thing {
  key: string;
  name: string;
  item?: Item;
}

export function Tray({ trip: t, day, idea }: { trip: Trip; day: string | null; idea?: boolean }) {
  const list: Thing[] = [
    ...entries(t, null).map(e => ({ key: e.key, name: (e.x as Item).title, item: e.x as Item })),
    ...(idea ? [] : offered(t)).map(s => ({ key: `stop:${s.id}`, name: s.city! })),
  ];
  const own = list.some(e => e.item);
  const can = daysOf(t).length > 0;
  const planned = planOf(t).items.filter(x => x.day);
  const lacks =
    daysOf(t).length >= 3 && planned.length >= 3
      ? [
          !planned.some(x => x.with_people) && 'time with people',
          !planned.some(x => x.physical) && 'physical day',
        ].filter(Boolean)
      : [];
  const chip = (e: Thing) => {
    if (ui.removing && e.item)
      return (
        <button
          key={e.key}
          type="button"
          className="chip danger"
          data-focus={`chip-${e.key}`}
          onClick={() => remove(t, 'item', e.item!, e.name)}
        >
          {`Remove ${e.name}`}
        </button>
      );
    if (!can)
      return (
        <span key={e.key} className="chip">
          {e.name}
        </span>
      );
    if (day)
      return (
        <button
          key={e.key}
          type="button"
          className="chip"
          data-key={e.key}
          data-focus={`chip-${e.key}`}
          onClick={() => pickDay(t, e.key, day)}
        >
          <Icon name="plus" />
          {e.name}
        </button>
      );
    return (
      <span key={e.key} data-key={e.key} data-focus={`chip-${e.key}`} className="chip-wrap">
        <DayMenu
          trip={t}
          itemKey={e.key}
          current={null}
          face={e.name}
          className="chip"
          label={`Add ${e.name} to a day`}
        />
      </span>
    );
  };
  return (
    <section className="tray" data-day="">
      <div className="row">
        <h2 className="h3">{idea ? 'Things to do there' : 'Not planned yet'}</h2>
        {own && (
          <button
            type="button"
            className="link"
            onClick={() => {
              ui.removing = !ui.removing;
              refresh();
            }}
          >
            {ui.removing ? 'Done' : 'Remove some'}
          </button>
        )}
      </div>
      {list.length ? (
        <>
          {can && (
            <p className="muted">
              {day ? `Press to add to ${dow(day)}, or drag onto a day.` : 'Press to choose a day, or drag onto one.'}
            </p>
          )}
          <div className="chips">{list.map(chip)}</div>
        </>
      ) : (
        <p className="muted">
          {idea
            ? 'Collect what you want to do. It waits for you in the planner.'
            : 'Keep things here that you want to do but have no day for yet.'}
        </p>
      )}
      <AddField trip={t} day={null} />
      {lacks.length > 0 && <p className="muted formula">{`This plan has no ${lacks.join(' or ')} yet.`}</p>}
    </section>
  );
}
