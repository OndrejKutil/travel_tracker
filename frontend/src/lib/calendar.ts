/* A calendar for picking a stretch of time as precisely as it is remembered:
   days, whole months or whole years. Values are 'YYYY-MM-DD', 'YYYY-MM' or 'YYYY'.
   It draws itself; components/DateField.tsx puts it on the page. */
import { range as sequence } from 'd3-array';
import { el, svgIcon } from './dom';
import { MONTHS, plural, range, today } from './format';

const pad = (n: number) => String(n).padStart(2, '0');
const key = (y: number, m?: number, d?: number) => [y, m && pad(m), d && pad(d)].filter(Boolean).join('-');
const utc = (k: string) => {
  const [y, m = 1, d = 1] = k.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
type Mode = 'days' | 'months' | 'years';
const LEN: Record<Mode, number> = { days: 10, months: 7, years: 4 };

/* Shift a key by n of its own units (days, months or years). */
function step(k: string, n: number) {
  const d = utc(k);
  if (k.length === 10) d.setUTCDate(d.getUTCDate() + n);
  else if (k.length === 7) d.setUTCMonth(d.getUTCMonth() + n);
  else d.setUTCFullYear(d.getUTCFullYear() + n);
  return d.toISOString().slice(0, k.length);
}

export interface DateFieldOptions {
  label: string;
  start: string | null;
  end: string | null;
  empty?: string;
  /** Days of other trips, shown with a dot. */
  marks?: Set<string>;
  /** The trip's own dates, when picking for one place. */
  within?: { start: string | null; end: string | null } | null;
  single?: boolean;
  exact?: boolean;
  onChange: (start: string | null, end: string | null) => void;
}

/** Fills `root` with the label, the button that shows the dates and the calendar it opens. */
export function mountDateField(root: HTMLElement, options: DateFieldOptions) {
  const {
    label,
    empty = 'Pick dates',
    marks = new Set<string>(),
    within = null,
    single = false,
    exact = false,
  } = options;
  let { start, end } = options;
  const words = () => range(start, end) || empty;
  const id = `cal${Math.random().toString(36).slice(2, 8)}`;
  const face = el('span', { id: `${id}v` }, words());
  const button = el(
    'button',
    {
      type: 'button',
      class: 'field pick',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-labelledby': `${id}l ${id}v`,
      // Pressing the button closes an open calendar by itself, before the click arrives.
      onpointerdown: () => {
        wasOpen = pop.matches(':popover-open');
      },
      onclick: () => {
        const close = wasOpen || pop.matches(':popover-open');
        wasOpen = false;
        if (close) pop.hidePopover();
        else open();
      },
    },
    face,
    svgIcon('calendar'),
  );
  const pop = el('div', { class: 'cal', popover: 'auto', role: 'dialog', 'aria-label': label });
  let wasOpen = false;
  let mode: Mode = 'days';
  let level: Mode = 'days';
  let at = '';
  let focusKey = '';
  let first: string | null = null;
  let hover: string | null = null;
  const wide = () => matchMedia('(min-width: 721px)').matches;

  function open() {
    const from = start || within?.start || today();
    mode = level = (Object.keys(LEN) as Mode[]).find(k => LEN[k] === (start || '').length) || 'days';
    at = from.length === 4 ? `${from}-01` : from.slice(0, 7);
    if (!start && !within?.start && !exact && wide()) at = step(at, -1); // most trips added are past ones
    first = null;
    hover = null;
    focusKey = (start || (from.length >= LEN[mode] ? from : today())).slice(0, LEN[mode]);
    paint();
    pop.showPopover();
    put();
    pop.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }
  function put() {
    if (matchMedia('(max-width: 720px)').matches) {
      pop.style.left = pop.style.top = '';
      return;
    }
    const b = button.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    pop.style.left = `${Math.max(12, Math.min(b.left, innerWidth - w - 12))}px`;
    pop.style.top = `${b.bottom + 8 + h > innerHeight && b.top - h - 8 > 0 ? b.top - h - 8 : Math.max(12, Math.min(b.bottom + 8, innerHeight - h - 12))}px`;
  }
  pop.ontoggle = e => button.setAttribute('aria-expanded', String((e as ToggleEvent).newState === 'open'));
  function set(a: string | null, b: string | null) {
    start = a;
    end = b;
    face.textContent = words();
    button.classList.toggle('empty', !start);
    options.onChange(a, b);
  }
  button.classList.toggle('empty', !start);

  function choose(k: string) {
    focusKey = k;
    hover = null;
    if (single) {
      set(k, null);
      return close();
    }
    if (LEN[level] < LEN[mode]) {
      // Only moving around: go to that month or year.
      at = level === 'years' ? `${k}-${at.slice(5)}` : k;
      level = level === 'years' ? 'months' : 'days';
      focusKey = LEN[level] === 10 ? `${at}-01` : at;
      return paint(true);
    }
    if (first && first !== k) {
      const [a, b] = [first, k].sort();
      first = null;
      set(a, b);
      return close();
    }
    if (first === k) {
      first = null;
      set(k, null); // the same day twice: a one-day trip
      return close();
    }
    first = k;
    set(k, null);
    paint(true);
  }
  function close() {
    pop.hidePopover();
    button.focus();
  }
  function setMode(m: Mode) {
    mode = level = m;
    first = null;
    focusKey = (start || `${at}-01`).padEnd(10, '-01').slice(0, LEN[m]);
    if (start && start.length !== LEN[m])
      set(
        start.length > LEN[m] ? start.slice(0, LEN[m]) : null,
        end && end.length > LEN[m] && end.slice(0, LEN[m]) !== start.slice(0, LEN[m]) ? end.slice(0, LEN[m]) : null,
      );
    paint();
    put();
  }
  function page(n: number) {
    at = level === 'days' ? step(at, n) : level === 'months' ? step(at, 12 * n) : step(at, 144 * n);
    focusKey = level === 'days' ? `${at}-01` : level === 'months' ? at : at.slice(0, 4);
    paint();
  }

  function cell(k: string, text: string, name: string) {
    const a = first || start;
    const b = first ? hover : end;
    const lo = a && b && b < a ? b : a;
    const hi = a && b ? (b < a ? a : b) : a;
    const same = !!lo && lo.length === k.length && LEN[level] === LEN[mode];
    const inside = same && k >= lo! && k <= hi!;
    const inTrip =
      within?.start &&
      k.length === 10 &&
      k.slice(0, within.start.length) >= within.start &&
      k.slice(0, (within.end || within.start).length) <= (within.end || within.start);
    return el(
      'button',
      {
        type: 'button',
        'data-key': k,
        tabindex: k === focusKey ? '0' : '-1',
        'aria-label': name,
        'aria-pressed': String(!!inside),
        'aria-current': k === today().slice(0, k.length) && 'date',
        class: [
          inside && 'in',
          same && k === lo && 'lo',
          same && k === hi && 'hi',
          marks.has(k) && 'mark',
          inTrip && 'within',
        ]
          .filter(Boolean)
          .join(' '),
        onclick: () => choose(k),
        onpointerenter: (e: PointerEvent) => {
          if (first && e.pointerType === 'mouse' && hover !== k) {
            hover = k;
            shade();
          }
        },
      },
      el('span', {}, text),
    );
  }
  /* While choosing the end, colour the days in between without redrawing. */
  function shade() {
    const [lo, hi] = [first!, hover || first!].sort();
    for (const c of pop.querySelectorAll<HTMLElement>('[data-key]')) {
      const k = c.dataset.key!;
      c.classList.toggle('in', k >= lo && k <= hi);
      c.classList.toggle('lo', k === lo);
      c.classList.toggle('hi', k === hi);
    }
  }
  function month(ym: string) {
    const [y, m] = ym.split('-').map(Number);
    const lead = (utc(`${ym}-01`).getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const title = () => {
      at = ym;
      level = 'months';
      focusKey = ym;
      paint(true);
    };
    return el(
      'div',
      { class: 'month' },
      el('button', { type: 'button', class: 'title', onclick: title }, `${MONTHS[m - 1]} ${y}`),
      el(
        'div',
        { class: 'grid days' },
        ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => el('i', { 'aria-hidden': 'true' }, d)),
        Array.from({ length: lead }, () => el('i')),
        sequence(1, count + 1).map(d => cell(key(y, m, d), String(d), `${d} ${MONTHS[m - 1]} ${y}`)),
      ),
    );
  }
  function body() {
    const y = +at.slice(0, 4);
    const from = y - (y % 12);
    if (level === 'days') return [month(at), wide() ? month(step(at, 1)) : null];
    if (level === 'months') {
      const title = () => {
        level = 'years';
        focusKey = String(y);
        paint(true);
      };
      return [
        el(
          'div',
          { class: 'month' },
          el('button', { type: 'button', class: 'title', onclick: title }, String(y)),
          el(
            'div',
            { class: 'grid big' },
            MONTHS.map((m, i) => cell(key(y, i + 1), m.slice(0, 3), `${m} ${y}`)),
          ),
        ),
      ];
    }
    return [
      el(
        'div',
        { class: 'month' },
        el('p', { class: 'title' }, `${from} to ${from + 11}`),
        el(
          'div',
          { class: 'grid big' },
          sequence(from, from + 12).map(n => cell(String(n), String(n), String(n))),
        ),
      ),
    ];
  }
  function hint() {
    if (single) return 'Pick the day';
    if (LEN[level] < LEN[mode]) return `Pick a ${level.slice(0, -1)} to look at`;
    if (first) return `Now the last ${mode.slice(0, -1)}, or the same one again`;
    if (!start) return `Pick the first ${mode.slice(0, -1)}`;
    const length = start.length === 10 && end ? Math.round((utc(end).getTime() - utc(start).getTime()) / 864e5) + 1 : 0;
    return range(start, end) + (length ? `, ${plural(length, 'day')}` : '');
  }
  const nameOf = (b: Element) => b.getAttribute('aria-label') || b.textContent;
  function paint(focus?: boolean) {
    // Everything is drawn anew, so the button that was pressed needs the focus back.
    const had = !focus && pop.contains(document.activeElement) ? nameOf(document.activeElement!) : null;
    const known =
      !single &&
      !exact &&
      el(
        'div',
        { class: 'known' },
        el('span', { class: 'muted' }, 'I know the'),
        el(
          'div',
          { class: 'seg', role: 'group', 'aria-label': 'How exactly you know it' },
          (
            [
              ['days', 'Days'],
              ['months', 'Month'],
              ['years', 'Year'],
            ] as const
          ).map(([m, t]) =>
            el('button', { type: 'button', 'aria-pressed': String(mode === m), onclick: () => setMode(m) }, t),
          ),
        ),
      );
    const turn = (cls: string, name: string, pic: string, n: number) =>
      el('button', { type: 'button', class: cls, 'aria-label': name, onclick: () => page(n) }, svgIcon(pic));
    const parts = [
      known,
      el(
        'div',
        { class: 'months' },
        turn('turn', 'Earlier', 'left', -1),
        ...body(),
        turn('turn next', 'Later', 'right', 1),
      ),
      el(
        'div',
        { class: 'foot' },
        el('span', { class: 'muted', role: 'status' }, hint()),
        el(
          'button',
          {
            type: 'button',
            class: 'link',
            onclick: () => {
              first = null;
              set(null, null);
              paint();
            },
          },
          'Clear',
        ),
        el('button', { type: 'button', class: 'link', onclick: close }, 'Done'),
      ),
    ];
    pop.replaceChildren(...parts.filter((x): x is HTMLDivElement => !!x));
    const same = had && [...pop.querySelectorAll('button')].find(b => nameOf(b) === had);
    if (same) same.focus();
    else if (focus || had) pop.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }
  pop.onkeydown = e => {
    const target = e.target as HTMLElement;
    const k = target.dataset?.key;
    if (!k) return;
    const row = level === 'days' ? 7 : 3;
    const move = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -row, ArrowDown: row } as Record<string, number>)[e.key];
    let to = move ? step(k, move) : null;
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      const n = e.key === 'PageUp' ? -1 : 1;
      to = level === 'days' ? `${step(k.slice(0, 7), n)}-01` : step(k, n * 12);
    }
    if (!to) return;
    e.preventDefault();
    focusKey = to;
    const there = pop.querySelector<HTMLElement>(`[data-key="${to}"]`);
    if (there) {
      target.tabIndex = -1;
      there.tabIndex = 0;
      there.focus();
      if (first) {
        hover = to;
        shade();
      }
    } else {
      at = to.length === 4 ? `${to}-01` : to.slice(0, 7);
      paint(true);
    }
  };
  const title = el('span', { class: 'label', id: `${id}l` }, label);
  root.append(title, button, pop);
  return () => {
    title.remove();
    button.remove();
    pop.remove();
  };
}
