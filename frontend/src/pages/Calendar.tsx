/* The calendar: a year with its holidays and the best dates to go away.
   /calendar, /calendar/12 (these dates), /calendar/new[/day], /calendar/edit/12, /calendar/holidays[/day]. */
import { useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { BestStrip } from '../components/BestStrip';
import { DateField } from '../components/DateField';
import { Icon } from '../components/Icon';
import { Menu } from '../components/Menu';
import { go, swap } from '../lib/address';
import {
  datesOf,
  holiday,
  holidaysIn,
  holidaysOf,
  loadHolidays,
  LONGEST,
  nextDates,
  removeDates,
  removeHolidays,
  saveDates,
  saveHoliday,
  setCountry,
  span,
  sum,
  tripsThen,
  weekend,
  workdays,
} from '../lib/best';
import { addDays, dow, MONTHS, nice, plural, range, today } from '../lib/format';
import { countdown } from '../lib/next';
import { state } from '../lib/state';
import { countryName, takenDays } from '../lib/trips';
import type { BestDates } from '../lib/types';
import type { Page } from './types';

type Dates = Omit<BestDates, 'id' | 'note'>;
const words = (d: Dates) => range(d.start, d.end, d.start.slice(0, 4) === d.end.slice(0, 4));
const exact = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) ? d : undefined);
const wide = () => matchMedia('(min-width: 1000px)').matches;

/** Puts a month right under what stays at the top. */
function showMonth(day: string) {
  const month = document.getElementById(`month-${+day.slice(5, 7)}`);
  if (!month) return;
  const side = document.querySelector<HTMLElement>('.best-side')!;
  const stuck = !wide() && getComputedStyle(side).position === 'sticky' ? side.offsetHeight : 0;
  const bar = document.getElementById('head')!.offsetHeight;
  scrollTo(0, month.getBoundingClientRect().top + scrollY - bar - stuck - 16);
}

/* ---------- the year ---------- */
interface YearProps {
  year: number;
  dates: (Dates & { id?: number })[];
  /** Outlined, and on top where dates overlap. */
  picked?: Dates;
  /** The day the Tab key gets to. */
  start: string;
  press: (day: string) => void;
}
function Year({ year, dates, picked, start, press }: YearProps) {
  const [at, setAt] = useState(start);
  const root = useRef<HTMLDivElement>(null);
  const { trips } = state;
  const taken = useMemo(() => takenDays(), [trips]);
  useLayoutEffect(() => setAt(start), [start]);
  const current = +at.slice(0, 4) === year ? at : `${year}-01-01`;
  const on = picked ? [picked, ...dates.filter(d => d !== picked)] : dates;
  function keys(e: KeyboardEvent) {
    const n = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    const from = (e.target as HTMLElement).dataset.day;
    if (!n || !from) return;
    e.preventDefault();
    const to = addDays(from, n);
    if (+to.slice(0, 4) !== year) return;
    setAt(to);
    root.current!.querySelector<HTMLElement>(`[data-day="${to}"]`)!.focus();
  }
  return (
    <div className="best-year" ref={root} onKeyDown={keys}>
      {MONTHS.map((name, m) => {
        const ym = `${year}-${String(m + 1).padStart(2, '0')}`;
        const lead = (new Date(Date.UTC(year, m, 1)).getUTCDay() + 6) % 7;
        const count = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
        const holidays = holidaysOf(year).filter(h => h.day.startsWith(ym));
        return (
          <section key={ym} id={`month-${m + 1}`} aria-label={`${name} ${year}`}>
            <h2>
              {name} {year}
            </h2>
            <div className="best-grid">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => (
                <i key={d} aria-hidden="true">
                  {d}
                </i>
              ))}
              {Array.from({ length: count }, (_, i) => {
                const d = `${ym}-${String(i + 1).padStart(2, '0')}`;
                const mine = on.find(x => d >= x.start && d <= x.end);
                const free = holiday(d);
                const off = mine?.off.includes(d);
                const look = [
                  mine && 'best',
                  mine && mine === picked && 'picked',
                  mine?.start === d && 'first',
                  mine?.end === d && 'last',
                  off && 'off',
                  free && !off && 'holiday',
                  weekend(d) && 'weekend',
                  taken.has(d) && 'taken',
                ];
                const said = [
                  nice(d),
                  free,
                  off && 'day off',
                  mine && `in the dates ${words(mine)}`,
                  taken.has(d) && 'a trip',
                ];
                return (
                  <button
                    key={d}
                    type="button"
                    data-day={d}
                    tabIndex={d === current ? 0 : -1}
                    style={i ? undefined : { gridColumnStart: lead + 1 }}
                    className={look.filter(Boolean).join(' ')}
                    aria-label={said.filter(Boolean).join(', ')}
                    aria-current={d === today() ? 'date' : undefined}
                    onClick={() => {
                      setAt(d);
                      press(d);
                    }}
                  >
                    <span>{i + 1}</span>
                  </button>
                );
              })}
            </div>
            {holidays.length > 0 && (
              <p className="muted">{holidays.map(h => `${+h.day.slice(8)} ${h.name}`).join(', ')}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

const Legend = () => (
  <ul className="best-legend">
    <li className="holiday">Holiday</li>
    <li className="off">Day off</li>
    <li className="best">Best dates</li>
    <li className="taken">A trip</li>
  </ul>
);

const Title = ({ children, year, turn }: { children: string; year: number; turn: (year: number) => void }) => (
  <div className="best-title">
    <h1>{children}</h1>
    <div role="group" aria-label="Year">
      <button type="button" aria-label={`Show ${year - 1}`} onClick={() => turn(year - 1)}>
        <Icon name="left" />
      </button>
      <b role="status">{year}</b>
      <button type="button" aria-label={`Show ${year + 1}`} onClick={() => turn(year + 1)}>
        <Icon name="right" />
      </button>
    </div>
  </div>
);

/* ---------- the best dates of the year ---------- */
function planTrip(d: BestDates) {
  state.dates = [d.start, d.end];
  go('/new');
}
const Actions = ({ d }: { d: BestDates }) => (
  <div className="best-actions">
    {d.end >= today() && (
      <button type="button" className="link" onClick={() => planTrip(d)}>
        Plan a trip then
      </button>
    )}
    <a className="link" href={`/calendar/edit/${d.id}`}>
      Change
    </a>
    <button type="button" className="link danger" onClick={() => void removeDates(d)}>
      Remove
    </button>
  </div>
);
const About = ({ d }: { d: BestDates }) => {
  const trips = tripsThen(d);
  return (
    <>
      {[holidaysIn(d), d.note, trips.length > 0 && `Then you have: ${trips.map(t => t.name).join(', ')}`]
        .filter(Boolean)
        .map(text => (
          <small key={text as string}>{text}</small>
        ))}
    </>
  );
};

interface ListProps {
  list: BestDates[];
  picked?: BestDates;
  pick: (d: BestDates) => void;
}
/** On a wide screen: all of them, one under another. */
const DatesList = ({ list, picked, pick }: ListProps) => (
  <ul className="best-list">
    {list.map(d => (
      <li key={d.id}>
        <button type="button" aria-pressed={d === picked} onClick={() => pick(d)}>
          <b>{words(d)}</b>
          {d === nextDates() && <span className="soon">{countdown(d)}</span>}
          <small>{sum(d)}</small>
          <BestStrip dates={d} />
          {d === picked && <About d={d} />}
        </button>
        {d === picked && <Actions d={d} />}
      </li>
    ))}
  </ul>
);
/** On a phone: a row to press, and what is chosen under it. */
const DatesRow = ({ list, picked, pick }: ListProps) => (
  <div className="best-row">
    <div className="best-chips">
      {list.map(d => (
        <button key={d.id} type="button" className="chip" aria-pressed={d === picked} onClick={() => pick(d)}>
          {words(d)}
        </button>
      ))}
    </div>
    {picked && (
      <>
        <p>
          <b>{sum(picked)}</b> {picked === nextDates() && <span className="soon">{countdown(picked)}</span>}
        </p>
        <About d={picked} />
        <Actions d={picked} />
      </>
    )}
  </div>
);

/** What a day is, and what can be done with it. */
function DayCard({ day, close }: { day: string; close: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const done = () => {
    close();
    document.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => card.current!.focus({ preventScroll: true }), [day]);
  const free = holiday(day);
  const off = state.calendar.dates.some(d => d.off.includes(day));
  return (
    <div
      className="best-card"
      role="dialog"
      aria-label={nice(day)}
      tabIndex={-1}
      ref={card}
      onKeyDown={e => e.key === 'Escape' && done()}
    >
      <h3>{nice(day)}</h3>
      <p className="muted">{free || (off ? 'A day off' : weekend(day) ? 'Weekend' : 'A working day')}</p>
      <div>
        <a className="link" href={`/calendar/new/${day}`}>
          Add dates from here
        </a>
        <a className="link" href={`/calendar/holidays/${day}`}>
          {free ? 'Change holiday' : 'Mark as a holiday'}
        </a>
        <button type="button" className="link" onClick={done}>
          Close
        </button>
      </div>
    </div>
  );
}

/* ---------- holidays ---------- */
function Country({ year }: { year: number }) {
  const [busy, setBusy] = useState(false);
  const { country } = state.calendar;
  const has = holidaysOf(year).length > 0;
  const all = useMemo(
    () => Object.entries(state.countries).sort((a, b) => a[1].localeCompare(b[1])),
    [state.countries],
  );
  async function load() {
    setBusy(true);
    await loadHolidays(country!, year, countryName(country!));
    setBusy(false);
  }
  return (
    <div className="best-country">
      <p className="muted">Public holidays in</p>
      <Menu
        face={<b>{country ? countryName(country) : 'Choose your country'}</b>}
        label={`Country: ${country ? countryName(country) : 'not chosen'}`}
        items={all.map(([code, label]) => ({ label, current: code === country, pick: () => void setCountry(code) }))}
      />
      <button
        type="button"
        className={has ? 'btn quiet' : 'btn'}
        disabled={!country || busy}
        onClick={() => void load()}
      >
        {busy ? 'Loading' : `Load holidays for ${year}`}
      </button>
    </div>
  );
}

function HolidayForm({ day, done }: { day?: string; done: (day: string) => void }) {
  const [when, setWhen] = useState(day ?? null);
  const [name, setName] = useState((day && holiday(day)) || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!when) return setError('Pick the day.');
    if (!name.trim()) {
      document.getElementById('holiday-name')!.focus();
      return setError('Write what holiday it is.');
    }
    setBusy(true);
    const { wrong } = await saveHoliday({ day: when, name: name.trim() });
    setBusy(false);
    setError(wrong || '');
    if (!wrong) done(when);
  }
  return (
    <form onSubmit={submit} noValidate>
      <DateField label="Day" single exact start={when} end={null} onChange={a => setWhen(a)} />
      <div>
        <label htmlFor="holiday-name">Holiday</label>
        <input
          id="holiday-name"
          className="field"
          autoComplete="off"
          autoFocus={!!day}
          maxLength={200}
          value={name}
          onChange={e => setName(e.target.value)}
        />
      </div>
      <p className="bad" role="alert">
        {error}
      </p>
      <div>
        <button className="pill" disabled={busy}>
          Save holiday
        </button>
      </div>
    </form>
  );
}

function Holidays({ year, day }: { year: number; day?: string }) {
  const [open, setOpen] = useState(!!day);
  const [round, setRound] = useState(0);
  const list = holidaysOf(year);
  return (
    <>
      <a className="link back" href="/calendar">
        <Icon name="left" />
        Best dates
      </a>
      <Country year={year} />
      <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
        Add a holiday yourself
      </button>
      {open && (
        <HolidayForm
          key={round}
          day={round ? undefined : day}
          done={d => {
            setRound(round + 1);
            showMonth(d);
          }}
        />
      )}
      {list.length > 0 && (
        <>
          <ul className="best-holidays">
            {list.map(h => (
              <li key={h.day}>
                <span>
                  <b>{h.name}</b>
                  <small>{nice(h.day)}</small>
                </span>
                <button type="button" className="link danger" onClick={() => void removeHolidays([h])}>
                  Remove<span className="sr-only"> {h.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="link danger" onClick={() => void removeHolidays(list)}>
            Remove all of {year}
          </button>
        </>
      )}
    </>
  );
}

/* ---------- adding and changing dates ---------- */
interface Choice {
  start: string | null;
  end: string | null;
  off: string[];
}
function pressed({ start, end, off }: Choice, d: string): Choice {
  if (start && end && d >= start && d <= end)
    return { start, end, off: off.includes(d) ? off.filter(x => x !== d) : [...off, d].sort() };
  if (!start || end) return { start: d, end: null, off: [] };
  const [a, b] = [start, d].sort();
  return { start: a, end: b, off: workdays({ start: a, end: b }) };
}
interface FormProps {
  choice: Choice;
  id: number | null;
  over: () => void;
  saved: (id: number) => void;
}
function DatesForm({ choice, id, over, saved }: FormProps) {
  const [note, setNote] = useState(() => state.calendar.dates.find(d => d.id === id)?.note ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { start, off } = choice;
  const end = choice.end ?? start;
  const shown = start && end ? { start, end, off: choice.end ? off : workdays({ start, end }) } : null;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!shown) return setError('Press the first day in the calendar.');
    if ((Date.parse(shown.end) - Date.parse(shown.start)) / 864e5 >= LONGEST)
      return setError(`That is too long: at most ${LONGEST} days.`);
    setBusy(true);
    const done = await saveDates(id, { ...shown, note: note.trim() });
    setBusy(false);
    if (done.wrong) setError(done.wrong);
    else saved(done.id!);
  }
  return (
    <form onSubmit={submit} noValidate>
      <div className="best-now">
        <h2>{shown ? words(shown) : 'No days yet'}</h2>
        {shown && <p className="muted">{sum(shown)}</p>}
        {shown && <BestStrip dates={shown} />}
      </div>
      <p role="status">
        {!start
          ? 'Press the first day in the calendar.'
          : !choice.end
            ? 'Now press the last day.'
            : 'Working days count as days off. Press a day to change that.'}
      </p>
      <div>
        <label htmlFor="best-note">Note, if you want one</label>
        <input
          id="best-note"
          className="field"
          autoComplete="off"
          maxLength={500}
          placeholder="A long weekend by the sea"
          value={note}
          onChange={e => setNote(e.target.value)}
        />
      </div>
      <p className="bad" role="alert">
        {error}
      </p>
      <div className="best-bar">
        <button className="btn" disabled={busy}>
          Save dates
        </button>
        <a className="link" href={id ? `/calendar/${id}` : '/calendar'}>
          Cancel
        </a>
        <button type="button" className="link" onClick={over}>
          Start over
        </button>
      </div>
    </form>
  );
}

/* ---------- the page ---------- */
const startYear = () => {
  const next = nextDates();
  if (next) return +next.start.slice(0, 4);
  const [year, month] = today().split('-').map(Number);
  return month === 12 ? year + 1 : year; // in December, this year has no dates left to find
};
const NOTHING: Choice = { start: null, end: null, off: [] };

function Best() {
  const { id, sub } = state.view;
  const mode = id === 'new' || id === 'edit' || id === 'holidays' ? id : 'list';
  const { dates } = state.calendar;
  const target = dates.find(d => d.id === +(mode === 'edit' ? sub! : id!));
  const given = exact(sub);
  const [year, setYear] = useState(() => +(target?.start ?? given ?? String(startYear())).slice(0, 4));
  const [choice, setChoice] = useState(NOTHING);
  const [day, setDay] = useState<string | null>(null);
  const list = datesOf(year);
  const next = nextDates();
  const picked =
    mode === 'list'
      ? target && list.includes(target)
        ? target
        : next && list.includes(next)
          ? next
          : list[0]
      : undefined;
  const address = `${mode}/${mode === 'list' ? '' : (sub ?? '')}`;

  // A new address starts anew: other dates to change, another day to begin with.
  const first = useRef(true);
  useLayoutEffect(() => {
    setDay(null);
    setChoice(
      mode === 'edit' && target
        ? { start: target.start, end: target.end, off: target.off }
        : mode === 'new' && given
          ? pressed(NOTHING, given)
          : NOTHING,
    );
    const to = target?.start ?? given;
    if (to) setYear(+to.slice(0, 4));
  }, [address, target?.id]);
  // Once the right year is drawn.
  useLayoutEffect(() => {
    const to = target?.start ?? given ?? (first.current && mode === 'list' ? picked?.start : undefined);
    const start = first.current || mode === 'holidays';
    // The page's own layout changes right after this: the map goes, the columns come.
    queueMicrotask(() => {
      if (to && +to.slice(0, 4) === year && (mode !== 'holidays' || wide())) showMonth(to);
      else if (start) scrollTo(0, 0);
    });
    first.current = false;
  }, [address, target?.id, year]);

  const chosen: Dates | undefined = choice.start
    ? {
        start: choice.start,
        end: choice.end ?? choice.start,
        off: choice.end ? choice.off : workdays({ start: choice.start, end: choice.start }),
      }
    : undefined;
  const making = mode === 'new' || mode === 'edit';
  const pick = (d: BestDates) => {
    setDay(null);
    if (d.id === +id!) showMonth(d.start);
    else swap(`/calendar/${d.id}`);
  };
  const press = (d: string) => (making ? setChoice(c => pressed(c, d)) : setDay(d));

  let side: ReactNode;
  if (mode === 'edit' && !target)
    side = (
      <>
        <p>These dates are no longer here.</p>
        <a className="link" href="/calendar">
          All best dates
        </a>
      </>
    );
  else if (making)
    side = (
      <DatesForm
        key={address}
        id={mode === 'edit' ? target!.id : null}
        choice={choice}
        over={() => setChoice(NOTHING)}
        saved={x => swap(`/calendar/${x}`)}
      />
    );
  else if (mode === 'holidays') side = <Holidays key={address} year={year} day={given} />;
  else if (!list.length && !holidaysOf(year).length)
    side = (
      <>
        <p className="lead">
          When a holiday falls near a weekend, one day off can make four free ones. Start with the holidays.
        </p>
        <Country year={year} />
        <a className="link" href="/calendar/holidays">
          Add a holiday yourself
        </a>
        <Find year={year} />
      </>
    );
  else
    side = (
      <>
        {list.length > 0 && <p className="muted">{total(list)}</p>}
        <div className="best-bar">
          <a className="btn" href="/calendar/new">
            Add dates
          </a>
          <a className="btn quiet" href="/calendar/holidays">
            Holidays
          </a>
        </div>
        <Legend />
        {list.length ? (
          <>
            <DatesList list={list} picked={picked} pick={pick} />
            <DatesRow list={list} picked={picked} pick={pick} />
          </>
        ) : (
          <Find year={year} />
        )}
      </>
    );
  const stays = making || (mode === 'list' && list.length > 0);
  return (
    <div className="best-page">
      <div className={`best-side${stays ? ' stays' : ''}`}>
        <Title
          year={year}
          turn={y => {
            setDay(null);
            setYear(y);
          }}
        >
          {mode === 'new'
            ? 'Add dates'
            : mode === 'edit'
              ? 'Change dates'
              : mode === 'holidays'
                ? 'Holidays'
                : 'Best dates'}
        </Title>
        {side}
      </div>
      <Year
        year={year}
        dates={making ? [] : list}
        picked={making ? chosen : picked}
        start={(making ? chosen : picked)?.start ?? today()}
        press={press}
      />
      {day && !making && <DayCard day={day} close={() => setDay(null)} />}
    </div>
  );
}

/** Days in two dates that overlap count once. */
function total(list: BestDates[]) {
  const free = new Set(list.flatMap(span));
  const off = new Set(list.flatMap(d => d.off));
  return `${plural(free.size, 'day')} for ${off.size ? plural(off.size, 'day') : 'no days'} off`;
}

const Find = ({ year }: { year: number }) => (
  <div className="best-find">
    <h2>Find the dates</h2>
    <p className="muted">Pick them yourself, or ask Claude:</p>
    <p className="said">Find my best dates for a trip in {year} and save them. I have 12 days off left.</p>
    <div className="best-actions">
      <a className="link" href="/calendar/new">
        Pick dates
      </a>
      <a className="link" href="/claude">
        Connect Claude
      </a>
    </div>
  </div>
);

export const calendarPage = (): Page => ({ key: 'calendar', top: <Best /> });
