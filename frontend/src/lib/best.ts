/* The calendar: public holidays, and the best dates to go away around them. Changes need a connection. */
import { keep } from './app';
import { rpc, server, signInTurn } from './api';
import { addDays, dow, plural, today } from './format';
import { state } from './state';
import { update } from './store';
import { toast } from './toast';
import { real } from './trips';
import type { BestDates, Calendar, Holiday } from './types';

type Span = Pick<BestDates, 'start' | 'end'>;

/** The longest dates the database takes. */
export const LONGEST = 100;
export const span = ({ start, end }: Span) => {
  const out: string[] = [];
  for (let d = start; d <= end && out.length < LONGEST; d = addDays(d, 1)) out.push(d);
  return out;
};
export const weekend = (d: string) => dow(d)[0] === 'S';
export const holiday = (d: string) => state.calendar.holidays.find(h => h.day === d)?.name;
/** The days to take off when nobody says otherwise. */
export const workdays = (s: Span) => {
  const free = new Set(state.calendar.holidays.map(h => h.day));
  return span(s).filter(d => !weekend(d) && !free.has(d));
};
export const sum = (d: Omit<BestDates, 'id' | 'note'>) =>
  `${plural(span(d).length, 'day')} for ${d.off.length ? plural(d.off.length, 'day') : 'no days'} off`;
export const holidaysIn = (s: Span) =>
  state.calendar.holidays
    .filter(h => h.day >= s.start && h.day <= s.end)
    .map(h => h.name)
    .join(', ');

export const datesOf = (year: number) =>
  state.calendar.dates.filter(d => +d.start.slice(0, 4) <= year && +d.end.slice(0, 4) >= year);
export const holidaysOf = (year: number) => state.calendar.holidays.filter(h => +h.day.slice(0, 4) === year);
/** The ones that are on, or the ones that come next. */
export const nextDates = () => state.calendar.dates.find(d => d.end >= today());
/** The trips that are already planned on some of these days. */
export const tripsThen = (s: Span) =>
  real().filter(t => t.start?.length === 10 && t.start <= s.end && (t.end?.length === 10 ? t.end : t.start) >= s.start);

/* ---------- changes ---------- */
let turn = 0;
/** Goes up with every change, so an answer that was asked for before it can be told apart. */
export const calendarTurn = () => turn;

/** Saves, then shows what the database has now. Returns what went wrong. */
async function save(name: string, args: object): Promise<{ id?: number; wrong?: string }> {
  const who = signInTurn();
  let id: number | undefined;
  turn++;
  try {
    id = await rpc<number>(name, args);
  } catch (e) {
    return { wrong: `Not saved: ${(e as Error).message}` };
  }
  const mine = ++turn;
  try {
    const calendar = await rpc<Calendar>('travel_calendar');
    if (who === signInTurn() && mine === turn) {
      state.calendar = calendar;
      keep({ calendar });
      update();
    }
  } catch {
    toast('Saved, but the calendar could not be shown anew. Open the page again.');
  }
  return { id };
}
/** For changes without a form that could show what went wrong. */
async function quietly(name: string, args: object) {
  const { wrong } = await save(name, args);
  if (wrong) toast(wrong);
  return !wrong;
}

/** Without `off`, or with exactly the working days, they follow the holidays from now on. */
export function saveDates(id: number | null, d: Omit<BestDates, 'id'>) {
  const usual = workdays(d).join() === [...d.off].sort().join();
  return save('travel_dates_save', {
    p_id: id,
    p: { start: d.start, end: d.end, note: d.note, off: usual ? null : d.off },
  });
}
export async function removeDates(d: BestDates) {
  const mark = (gone: boolean) => quietly('travel_dates_set_deleted', { p_ids: [d.id], p_deleted: gone });
  if (await mark(true)) toast('Dates removed', () => void mark(false));
}

export const saveHoliday = (h: Holiday) => save('travel_holidays_save', { p_days: [h] });
const markHolidays = (list: Holiday[], gone: boolean) =>
  quietly('travel_holidays_set_deleted', { p_days: list.map(h => h.day), p_deleted: gone });
export async function removeHolidays(list: Holiday[]) {
  const text = list.length === 1 ? `Removed ${list[0].name}` : `Removed ${plural(list.length, 'holiday')}`;
  if (await markHolidays(list, true)) toast(text, () => void markHolidays(list, false));
}
export const setCountry = (country: string) => quietly('travel_set_country', { p_country: country });

/** Asks the server for a year's holidays. The ones that are there already stay as they are. */
export async function loadHolidays(country: string, year: number, name: string) {
  let found: Holiday[] | null;
  try {
    found = await server<Holiday[] | null>(`/api/holidays?country=${country}&year=${year}`);
  } catch (e) {
    return toast(`Could not load the holidays: ${(e as Error).message}`);
  }
  if (!found?.length) return toast(`No holidays came for ${name}. Try again later, or add them yourself.`);
  const added = found.filter(h => !holiday(h.day));
  if (!added.length) return toast(`All holidays for ${year} are already here`);
  if (await quietly('travel_holidays_save', { p_days: added }))
    toast(`Added ${plural(added.length, 'holiday')} for ${year}`, () => void markHolidays(added, true));
}
