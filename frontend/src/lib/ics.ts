/* A planned trip as a calendar file: the trip, its transport and where to sleep. */
import { saveFile } from './download';
import { addDays } from './format';
import { arrival, exact, placed, planOf } from './planner/data';
import { listing } from './trips';
import type { Transport, Trip } from './types';

const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/** A line may have 75 bytes; the rest goes on the next one, after a space. */
function fold(line: string) {
  const out: string[] = [];
  let part = '';
  let size = 0;
  for (const c of line) {
    const n = new TextEncoder().encode(c).length;
    if (size + n > 74) {
      out.push(part);
      part = '';
      size = 0;
    }
    part += c;
    size += n;
  }
  return [...out, part].join('\r\n ');
}
const date = (day: string) => day.replaceAll('-', '');
const allDay = (from: string, after: string) => [`DTSTART;VALUE=DATE:${date(from)}`, `DTEND;VALUE=DATE:${date(after)}`];
/* Without a time zone: 9:30 is 9:30 where it happens, whatever the calendar is set to. */
const time = (day: string, at: string) => `${date(day)}T${at.replace(':', '')}00`;

const WAY: Record<Transport['way'], string> = {
  plane: 'Flight',
  train: 'Train',
  bus: 'Bus',
  boat: 'Boat',
  car: 'Drive',
};
function when(x: Transport) {
  if (!x.leaves_at) return allDay(x.leaves_on, addDays(x.leaves_on, 1));
  const start = time(x.leaves_on, x.leaves_at);
  const end = x.arrives_at && time(x.arrives_on || x.leaves_on, x.arrives_at);
  // Flying west it can arrive "before" it left.
  return [`DTSTART:${start}`, ...(end && end > start ? [`DTEND:${end}`] : [])];
}

/** Booking codes stay out: calendars are often shared. */
export function calendarOf(t: Trip, site = location.origin) {
  const { stays, transport } = planOf(t);
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const end = exact(t.end) ? t.end : t.start!;
  const event = (id: string, path: string, name: string, dates: string[], about: string[], more: string[] = []) => [
    'BEGIN:VEVENT',
    `UID:${id}@travel.ondrejkutil.com`,
    `DTSTAMP:${stamp}`,
    ...dates,
    `SUMMARY:${escape(name)}`,
    `DESCRIPTION:${escape([...about, `${site}${path}`].filter(Boolean).join('\n'))}`,
    ...more,
    'END:VEVENT',
  ];
  const where = (name: string, p?: { lat: number; lon: number } | null) => [
    ...(name ? [`LOCATION:${escape(name)}`] : []),
    ...(p ? [`GEO:${p.lat};${p.lon}`] : []),
  ];
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Travel Tracker//EN',
    'CALSCALE:GREGORIAN',
    ...event(
      `trip-${t.id}`,
      `/trip/${t.id}`,
      t.name,
      allDay(t.start!, addDays(end, 1)),
      [t.stops.length ? listing(t) : ''],
      ['TRANSP:TRANSPARENT'],
    ),
    ...transport.flatMap(x =>
      event(
        `transport-${x.id}`,
        `/trip/${t.id}/transport/${x.id}`,
        `${WAY[x.way]}: ${x.from_name} to ${x.to_name}`,
        when(x),
        [
          x.status === 'open' ? 'Not booked yet' : '',
          x.number,
          x.leaves_at ? `Leaves ${x.leaves_at}` : '',
          arrival(x).replace('arrives', 'Arrives'),
          x.terminal && `Terminal or platform: ${x.terminal}`,
          x.seat && `Seat: ${x.seat}`,
          x.leaves_at || x.arrives_at ? 'Times are local.' : '',
        ],
        where(x.from_name, x.from_lat != null && x.from_lon != null ? { lat: x.from_lat, lon: x.from_lon } : null),
      ),
    ),
    ...stays
      .filter(s => s.status !== 'option')
      .flatMap(s =>
        event(
          `stay-${s.id}`,
          `/trip/${t.id}/stay/${s.id}`,
          `Sleep: ${s.name}`,
          allDay(s.check_in, s.check_out),
          [s.status === 'chosen' ? 'Not booked yet' : '', s.check_in_at ? `Check in from ${s.check_in_at}` : ''],
          ['TRANSP:TRANSPARENT', ...where(s.place, placed(s) ? s : null)],
        ),
      ),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}

export function downloadCalendar(t: Trip) {
  const name = t.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'trip';
  saveFile(new Blob([calendarOf(t)], { type: 'text/calendar;charset=utf-8' }), `${name}.ics`);
}
