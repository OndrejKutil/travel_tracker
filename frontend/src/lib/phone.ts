/* Only in the iPhone app: hands the widgets and the reminders what they need, and takes back what was ticked in a
   widget. ios/Shared/Snapshot.swift reads the same shape; keep the two in step. */
import { go } from './address';
import { signedIn } from './api';
import { addDays, brief, far, km, MONTHS, nice, plural, range, today, uniq } from './format';
import { native } from './native';
import { arrival, beds, daysOf, entries, exact, missing, nags, placed, planOf, type Entry } from './planner/data';
import { all, setDone } from './planner/lists';
import { nextTrip, planned } from './next';
import { state } from './state';
import { storage } from './storage';
import { onUpdate, update } from './store';
import { ahead, countryName, ideas, isLocal, listing, real, stopName, wanted } from './trips';
import type { Transport, Trip } from './types';

const call = native!;

/* ---------- what the phone says ---------- */
export interface PhoneInfo {
  version: string;
  lock: boolean;
  /** "Face ID" or "Touch ID"; empty when the phone has only a code. */
  face: string;
  /** Whether reminders may be shown: not asked yet, yes or no. */
  notes: 'ask' | 'yes' | 'no';
}
export const phone = { info: null as PhoneInfo | null };
export async function ask() {
  phone.info = await call<PhoneInfo>('info');
  update();
}
/** Turning the lock off asks for the face first, and may be refused. */
export async function setLock(on: boolean) {
  await call('lock', on).catch(() => {});
  await ask();
}
export const openPhoneSettings = () => void call('settings').catch(() => {});
/* ---------- widgets ---------- */
const at = (e: { lat?: number | null; lon?: number | null }) => (placed(e) ? [e.lon, e.lat] : null);
const first = (text: string) => text.split('\n')[0].slice(0, 60);

function row(e: Entry, before: Entry[]) {
  if (e.type === 'transport') {
    const x = e.x;
    return {
      at: x.leaves_at,
      until: x.arrives_on === x.leaves_on ? x.arrives_at : null,
      title: `${x.from_name} to ${x.to_name}`,
      sub: arrival(x).replace('arrives', 'Arrives'),
      ride: ride(x),
    };
  }
  const x = e.x;
  const from = before
    .map(b => (b.type === 'item' ? b.x : { lat: b.x.to_lat, lon: b.x.to_lon }))
    .filter(placed)
    .at(-1);
  const away = from && placed(x) ? km(from, x) : 0;
  return {
    at: x.at,
    until: null,
    title: x.title,
    sub: [first(x.notes), away >= 0.1 && `${far(away)} away`].filter(Boolean).join(', '),
    ride: null,
  };
}
const ride = (x: Transport) => ({
  way: x.way,
  from: x.from_name,
  to: x.to_name,
  day: x.leaves_on,
  at: x.leaves_at,
  arrives: x.arrives_at,
  terminal: x.terminal,
  seat: x.seat,
  code: x.code,
});

const start = (t: Trip) =>
  [...planOf(t).transport].sort((a, b) =>
    `${a.leaves_on}${a.leaves_at || ''}`.localeCompare(`${b.leaves_on}${b.leaves_at || ''}`),
  )[0] as Transport | undefined;

function tripFor(t: Trip) {
  const go = start(t);
  const todo = all(t.id, 'todo');
  const place = t.stops.find(s => s.city) ?? t.stops[0];
  return {
    id: t.id,
    name: t.name || listing(t),
    place: place ? stopName(place) : t.name,
    start: exact(t.start) ? t.start : null,
    end: exact(t.end) ? t.end : exact(t.start) ? t.start : null,
    when: range(t.start, t.end, true),
    ride: go ? ride(go) : null,
    from: (go && at({ lat: go.from_lat, lon: go.from_lon })) || (state.home && at(state.home)),
    to: (go && at({ lat: go.to_lat, lon: go.to_lon })) || at(t.stops.find(placed) ?? {}),
    lands: uniq(t.stops.map(s => s.country)),
    missing: nags(t) ? missing(t) : [],
    done: todo.filter(x => x.done).length,
    total: todo.length,
    todo: todo
      .filter(x => !x.done)
      .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
      .slice(0, 8)
      .map(x => ({ id: x.id, title: x.title, due: x.due })),
    days: daysOf(t).map(day => {
      const list = entries(t, day);
      return { day, bed: beds(t, day)[0]?.name ?? null, rows: list.map((e, i) => row(e, list.slice(0, i))) };
    }),
  };
}

const coming = () => uniq([nextTrip(), ...planned()].filter((t): t is Trip => !!t)).slice(0, 3);

function snapshot() {
  const past = real().filter(t => !ahead(t));
  const abroad = (s: { country: string }) => !state.home || !isLocal(s);
  const last = past.filter(t => t.start && t.stops.some(abroad)).sort((a, b) => b.start!.localeCompare(a.start!))[0] as
    Trip | undefined;
  const been = uniq(past.flatMap(t => t.stops.map(s => s.country)));
  return {
    trips: coming().map(tripFor),
    countries: uniq(past.flatMap(t => t.stops.filter(abroad).map(s => s.country))).length,
    last: last && {
      name: countryName(last.stops.filter(abroad).at(-1)!.country),
      when: range(last.start!.slice(0, 7)).replace(/^(\w{3})\w*/, '$1'),
    },
    been,
    want: uniq(wanted().flatMap(t => t.stops.map(s => s.country))).filter(c => !been.includes(c)),
    ideas: ideas()
      .filter(t => t.months?.length)
      .map(t => ({
        id: t.id,
        name: t.name || listing(t),
        months: t.months,
        sub: [uniq(t.stops.map(s => countryName(s.country))).join(', '), t.length_days && plural(t.length_days, 'day')]
          .filter(Boolean)
          .join(', '),
      })),
  };
}

/* ---------- reminders ---------- */
export const REMINDERS = {
  trip: ['calendar', 'Before a trip', 'The evening before, 18:00'],
  ride: ['train', 'Before transport', '2 hours before it leaves'],
  todo: ['lists', 'Things to do', 'On their day, 9:00'],
} as const;
export type Reminder = keyof typeof REMINDERS;
const off = () => storage.get<Reminder[]>('travel.reminders.off') ?? [];
export const reminds = (kind: Reminder) => !off().includes(kind);
export function remind(kind: Reminder, on: boolean) {
  storage.set('travel.reminders.off', on ? off().filter(k => k !== kind) : [...off(), kind]);
  update();
}

const VEHICLE: Record<Transport['way'], string> = {
  plane: 'Flight',
  train: 'Train',
  bus: 'Bus',
  boat: 'Boat',
  car: 'Drive',
};
const twoHoursBefore = (day: string, time: string) => {
  const m = +time.slice(0, 2) * 60 + +time.slice(3) - 120;
  const clock = [Math.floor(((m + 1440) % 1440) / 60), (m + 1440) % 60].map(n => String(n).padStart(2, '0')).join(':');
  return `${m < 0 ? addDays(day, -1) : day}T${clock}`;
};

/** Times are those of the phone, wherever it is. */
function reminders() {
  const list: { id: string; at: string; title: string; text: string; open: string }[] = [];
  for (const t of coming()) {
    const name = t.name || listing(t);
    const home = `/trip/${t.id}`;
    const go = start(t);
    const left = all(t.id, 'todo').filter(x => !x.done);
    if (reminds('trip') && exact(t.start))
      list.push({
        id: `trip-${t.id}`,
        at: `${addDays(t.start, -1)}T18:00`,
        title: `Tomorrow: ${name}`,
        text:
          [
            go?.leaves_at && go.leaves_on === t.start && `${VEHICLE[go.way]} at ${go.leaves_at} from ${go.from_name}.`,
            left.length > 0 && `${plural(left.length, 'thing')} left to do.`,
          ]
            .filter(Boolean)
            .join(' ') || 'Have a good trip.',
        open: home,
      });
    if (reminds('ride'))
      for (const x of planOf(t).transport)
        if (x.leaves_at)
          list.push({
            id: `ride-${x.id}`,
            at: twoHoursBefore(x.leaves_on, x.leaves_at),
            title: `${VEHICLE[x.way]} at ${x.leaves_at}`,
            text: `${x.from_name} to ${x.to_name}${x.terminal ? `, ${x.terminal}` : ''}.`,
            open: `/trip/${t.id}/transport/${x.id}`,
          });
    if (reminds('todo'))
      for (const x of left)
        if (x.due)
          list.push({
            id: `todo-${x.id}`,
            at: `${x.due}T09:00`,
            title: x.title,
            text: `To do by today, for ${name}.`,
            open: `/trip/${t.id}/lists`,
          });
  }
  const now = `${today()}T${new Date().toTimeString().slice(0, 5)}`;
  // The phone keeps at most 64 of them.
  return list
    .filter(x => x.at > now)
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, 60);
}

/* ---------- in step ---------- */
const told: Record<string, string> = {};
/** Tells the phone only what changed. */
function tell(what: string, data: unknown) {
  const text = JSON.stringify(data);
  if (told[what] === text) return;
  told[what] = text;
  void call(what, data).then(
    () => what === 'reminders' && phone.info?.notes === 'ask' && void ask(),
    () => delete told[what],
  );
}
async function takeTicks() {
  const ticks = await call<Record<string, boolean>>('ticks');
  for (const [id, done] of Object.entries(ticks)) setDone(+id, done);
}
function sync() {
  if (state.trips) {
    // The names of the countries come a moment after the first trips.
    if (!Object.keys(state.countries).length) return;
    tell('widgets', snapshot());
    tell('reminders', reminders());
  } else if (!signedIn()) {
    tell('widgets', null);
    tell('reminders', []);
  }
}

export function startPhone() {
  let timer: ReturnType<typeof setTimeout>;
  let ticked = false;
  onUpdate(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      // What was ticked in a widget comes first, or the widget would get it back unticked.
      if (state.trips && !ticked) {
        ticked = true;
        void takeTicks().finally(sync);
      } else sync();
    }, 400);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(timer);
      sync();
      return;
    }
    if (state.trips) void takeTicks();
    void ask();
  });
  addEventListener('native-open', e => go((e as CustomEvent<string>).detail));
  void ask();
}
