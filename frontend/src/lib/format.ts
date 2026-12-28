/* Plain helpers about words, numbers and dates. */
import { geoDistance } from 'd3-geo';
import type { MaybePoint } from './types';

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
export const uniq = <T>(list: T[]) => [...new Set(list)];
export const metres = (n: number) => `${n.toLocaleString('en-GB')} m`;
export const far = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString('en-GB')} km`;
export const km = (a?: MaybePoint | null, b?: MaybePoint | null) =>
  a?.lat == null || b?.lat == null ? 0 : geoDistance([a.lon!, a.lat], [b.lon!, b.lat]) * 6371;
export const money = (n: number, currency: string) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    maximumFractionDigits: n % 1 ? 2 : 0,
    minimumFractionDigits: n % 1 ? 2 : 0,
  })
    .format(n)
    .replace(/^(\D+?)\s*(\d.*)$/, '$2 $1')
    .trim();

export const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
};

/** Like 09:30. */
export const timeNow = () => {
  const d = new Date();
  return [d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
};

/* Exact days, 'YYYY-MM-DD'. */
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const daysFrom = (a: string, b: string) => {
  const out: string[] = [];
  for (let d = a; d <= b && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
};

/** Working days among them, without weekends and Czech public holidays. */
export function daysOff(list: string[]) {
  const fixed = ['01-01', '05-01', '05-08', '07-05', '07-06', '09-28', '10-28', '11-17', '12-24', '12-25', '12-26'];
  const easter = (y: number) => {
    const a = y % 19;
    const b = Math.floor(y / 100);
    const c = y % 100;
    const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
    const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
    return `${y}-${String(Math.floor(f / 31)).padStart(2, '0')}-${String((f % 31) + 1).padStart(2, '0')}`;
  };
  return list.filter(d => {
    const weekday = new Date(d).getUTCDay();
    const sunday = easter(+d.slice(0, 4));
    return (
      weekday && weekday < 6 && !fixed.includes(d.slice(5)) && d !== addDays(sunday, -2) && d !== addDays(sunday, 1)
    );
  }).length;
}

/** '9', '930', '9.30' and '09:30' as '09:30'. Nothing typed is null, nonsense is undefined. */
export function clock(text: string): string | null | undefined {
  const s = text.trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})(?:\s*[:.,h]?\s*(\d{2}))?$/);
  if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return undefined;
  return `${m[1].padStart(2, '0')}:${m[2] || '00'}`;
}

/** '12 400' and '12,400.50' as a number. Nothing typed is null, nonsense is NaN. */
export function amount(text: string): number | null {
  const v = text
    .replace(/\s/g, '')
    .replace(/,(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  return v === '' ? null : /^\d{1,9}(\.\d{1,2})?$/.test(v) ? +v : NaN;
}

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dow = (d: string) => DOW[new Date(`${d}T00:00Z`).getUTCDay()];
export const nice = (d: string) => `${dow(d)} ${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
export const brief = (d: string) => `${dow(d).slice(0, 3)} ${+d.slice(8)}`;

/** 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' (one or a stretch) in words. */
export function range(a?: string | null, b?: string | null, noYear?: boolean): string {
  if (!a) return b ? range(b, null, noYear) : '';
  const parts = (s: string) => {
    const [y, m, d] = s.split('-');
    return { y, m: m && MONTHS[+m - 1], d: d && String(+d) };
  };
  const p = parts(a);
  const q = b && b !== a ? parts(b) : null;
  const short = (m: string) => (m.length > 4 ? m.slice(0, 3) : m);
  const f = (x: ReturnType<typeof parts>, year: boolean) =>
    [x.d, x.m && (x.d ? short(x.m) : x.m), (year || !x.m) && x.y].filter(Boolean).join(' ');
  if (!q) return f(p, !noYear);
  if (p.y !== q.y) return `${f(p, true)} to ${f(q, true)}`;
  if (p.d && q.d && p.m === q.m) return `${p.d} to ${f(q, !noYear)}`;
  if (!q.m) return f(p, !noYear);
  return `${f(p, false)} to ${f(q, !noYear)}`;
}
