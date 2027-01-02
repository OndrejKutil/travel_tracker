/* How many days off work a trip takes, by the public holidays of the country in the calendar. */
import { useEffect, useState } from 'react';
import { server } from './api';
import { addDays, dow, uniq } from './format';
import { state } from './state';
import type { Holiday } from './types';

/* Czech holidays are known without asking, so they are there offline too. */
function czech(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  const easter = `${year}-${String(Math.floor(f / 31)).padStart(2, '0')}-${String((f % 31) + 1).padStart(2, '0')}`;
  const fixed = ['01-01', '05-01', '05-08', '07-05', '07-06', '09-28', '10-28', '11-17', '12-24', '12-25', '12-26'];
  return [...fixed.map(x => `${year}-${x}`), addDays(easter, -2), addDays(easter, 1)];
}

const answers = new Map<string, Promise<string[] | null>>();
function holidays(country: string, year: number): Promise<string[] | null> {
  if (country === 'CZ') return Promise.resolve(czech(year));
  const url = `/api/holidays?country=${country}&year=${year}`;
  if (!answers.has(url))
    answers.set(
      url,
      server<Holiday[] | null>(url).then(list => {
        if (!list?.length) answers.delete(url); // no answer now, maybe the next time
        return list?.length ? list.map(h => h.day) : null;
      }),
    );
  const answer = answers.get(url)!;
  answer.catch(() => answers.delete(url));
  return answer;
}

/** Without weekends and holidays, also the ones added by hand. Null until the holidays are known. */
export function useDaysOff(days: string[]): number | null {
  const { country } = state.calendar;
  const years = uniq(days.map(d => d.slice(0, 4))).join();
  const asked = country && years ? `${country} ${years}` : '';
  const [known, setKnown] = useState<{ asked: string; free: string[] } | null>(null);
  useEffect(() => {
    let live = true;
    const [code, list] = asked.split(' ');
    if (list)
      Promise.all(list.split(',').map(y => holidays(code, +y))).then(
        all => {
          if (live && all.every(x => x)) setKnown({ asked, free: all.flatMap(x => x!) });
        },
        () => {
          /* it is left out */
        },
      );
    return () => {
      live = false;
    };
  }, [asked]);
  if (!asked || known?.asked !== asked) return null;
  const free = new Set([...known.free, ...state.calendar.holidays.map(h => h.day)]);
  return days.filter(d => dow(d)[0] !== 'S' && !free.has(d)).length;
}
