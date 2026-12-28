import { spots } from '../../lib/planner/data';
import { ui, where, wide } from '../../lib/planner/screen';
import { state } from '../../lib/state';
import type { Trip } from '../../lib/types';
import type { Page } from '../types';
import { AllDays } from './AllDays';
import { Bookings } from './Bookings';
import { DayView } from './DayView';
import { DiaryView } from './DiaryView';
import { ListsView } from './ListsView';
import { Notices } from './Notices';
import { PlanTop, ViewBar } from './PlanTop';
import { StayForm } from './StayForm';
import { DayStrip } from './DayStrip';
import { TodayView } from './TodayView';
import { TransportForm } from './TransportForm';
import { Tray } from './Tray';

export function planPage(t: Trip): Page {
  const { sub, day } = where(t);
  const top = <PlanTop trip={t} sub={sub} day={day} />;
  // On a phone these are for reading, writing and one glance: no map in the way.
  if (sub === 'today')
    return { split: wide(), map: wide(), planning: 'today', top, body: <TodayView trip={t} day={day!} /> };
  if (sub === 'diary') return { split: wide(), map: wide(), planning: 'diary', top, body: <DiaryView trip={t} /> };
  if (sub === 'lists') return { planning: 'lists', top, body: <ListsView trip={t} /> };
  if (sub === 'day')
    return {
      split: true,
      map: true,
      planning: 'day',
      top: (
        <>
          {top}
          <ViewBar trip={t} on="day" day={day} />
          <DayStrip trip={t} day={day} />
        </>
      ),
      body: (
        <>
          <Notices trip={t} />
          {day && <DayView key={day} trip={t} day={day} />}
          <Tray trip={t} day={day} />
        </>
      ),
    };
  if (sub === 'all')
    return {
      map: spots(t).length > 0,
      planning: 'all',
      top: (
        <>
          {top}
          <ViewBar trip={t} on="all" day={null} />
        </>
      ),
      body: (
        <>
          <Notices trip={t} />
          <AllDays trip={t} />
          <Tray trip={t} day={null} />
        </>
      ),
    };
  if (sub === 'bookings') return { split: true, map: true, planning: 'bookings', top, body: <Bookings trip={t} /> };
  const form = ui.form;
  return {
    split: true,
    map: true,
    planning: 'form',
    editing: true,
    top: !form ? null : form.type === 'stay' ? (
      <StayForm key={state.generation} form={form} />
    ) : (
      <TransportForm key={state.generation} form={form} />
    ),
  };
}
