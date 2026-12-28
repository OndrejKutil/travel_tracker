/* The diary: one text for each day of a trip. What was typed is also kept in the browser until it is saved,
   so it outlives a closed page, a lost connection and a session that ran out. */
import { signInTurn } from '../api';
import { nice } from '../format';
import { storage } from '../storage';
import { update } from '../store';
import { toast } from '../toast';
import type { DiaryDay, Trip } from '../types';
import { queue } from './line';

const DRAFTS = 'travel.diary';
const keyOf = (trip: number, day: string) => `${trip}/${day}`;
const parts = (key: string) => ({ trip: +key.split('/')[0], day: key.split('/')[1] });

let saved = new Map<string, string>();
/** Typed and not sent yet, and sent without an answer yet. */
const typed = new Map<string, string>();
const flying = new Map<string, string>();
/** Every text this page knew or sent for a day, to notice one written somewhere else. */
const known = new Map<string, Set<string>>();
const wrote = new Set<string>();
let trouble = '';
let timer: ReturnType<typeof setTimeout>;
let tries = 0;

const know = (key: string, text: string) => {
  if (!known.has(key)) known.set(key, new Set());
  known.get(key)!.add(text);
};

interface Drafts {
  user: string | null;
  days: Record<string, string>;
}
const user = () => storage.get<string>('travel.user');
const drafts = () => {
  const d = storage.get<Drafts>(DRAFTS);
  return d?.user === user() ? d.days : {};
};
/** Only this day, as another tab may keep others there. */
function keepDraft(key: string, text: string | null) {
  const days = { ...drafts() };
  if (text == null) delete days[key];
  else days[key] = text;
  storage.set(DRAFTS, Object.keys(days).length ? { user: user(), days } : null);
}

export function loadDiary(list?: DiaryDay[] | null) {
  saved = new Map((list || []).map(d => [keyOf(d.trip, d.day), d.text]));
  for (const [key, text] of saved) know(key, text);
  // Left from a page that closed before it could save.
  for (const [key, text] of Object.entries(drafts()))
    if (!typed.has(key) && !flying.has(key)) {
      if (saved.get(key) === text) keepDraft(key, null);
      else typed.set(key, text);
    }
  if (typed.size) later(300);
}
/** The account left this page. When the session ran out by itself, what is not saved waits for the same person. */
export function forgetDiary(expired: boolean) {
  clearTimeout(timer);
  saved = new Map();
  for (const x of [typed, flying, known, wrote]) x.clear();
  trouble = '';
  tries = 0;
  if (!expired) storage.set(DRAFTS, null);
}
const copy = () => ({ diary: [...saved].map(([key, text]) => ({ ...parts(key), text })) });

const now = (key: string) => typed.get(key) ?? flying.get(key) ?? saved.get(key) ?? '';
export const textOf = (t: Trip, day: string) => now(keyOf(t.id, day));
/** The days that have something written. */
export const written = (t: Trip) =>
  [...new Set([...saved.keys(), ...flying.keys(), ...typed.keys()])]
    .filter(key => parts(key).trip === t.id && now(key).trim())
    .map(key => parts(key).day)
    .sort();

/** What to say under the field. */
export function stateOf(t: Trip, day: string): 'saved' | 'saving' | 'failed' | null {
  const key = keyOf(t.id, day);
  if (typed.has(key) || flying.has(key)) return trouble ? 'failed' : 'saving';
  return wrote.has(key) ? 'saved' : null;
}
export const whyNot = () => trouble;
export const diaryUnsaved = () => !!trouble;

const later = (ms: number) => {
  clearTimeout(timer);
  timer = setTimeout(flushDiary, ms);
};
function set(key: string, text: string) {
  typed.set(key, text);
  keepDraft(key, text);
  later(700);
  update();
}
export const write = (t: Trip, day: string, text: string) => set(keyOf(t.id, day), text);

export function flushDiary() {
  clearTimeout(timer);
  const all = [...typed];
  typed.clear();
  for (const [key, text] of all) {
    const { trip, day } = parts(key);
    const clean = text.trim() ? text : '';
    const turn = signInTurn();
    flying.set(key, text);
    queue<string>('travel_diary_save', { p_trip: trip, p_day: day, p_text: clean }, () => {
      if (clean) saved.set(key, clean);
      else saved.delete(key);
      return copy();
    }).then(
      before => {
        if (turn !== signInTurn()) return;
        if (flying.get(key) === text) flying.delete(key);
        if (!typed.has(key) && !flying.has(key)) keepDraft(key, null);
        wrote.add(key);
        trouble = '';
        tries = 0;
        update();
        const other = before && !known.get(key)?.has(before) && !clean.includes(before);
        know(key, clean);
        if (other) toast(`${nice(day)} was also written somewhere else.`, () => both(key, before), 'Keep both');
        else if (before && !clean && !now(key).trim()) toast(`Cleared ${nice(day)}`, () => both(key, before));
      },
      (e: Error) => {
        if (turn !== signInTurn()) return;
        if (flying.get(key) === text) flying.delete(key);
        if (!typed.has(key) && !flying.has(key)) typed.set(key, text);
        if (!trouble) toast(`Diary not saved: ${e.message}`, flushDiary, 'Try again');
        trouble = e.message;
        // By itself a few times; then when the connection is back, something is typed or the page is opened.
        if (tries < 5) later(4000 * 2 ** tries++);
        update();
      },
    );
  }
}
/** A text that waited for the connection was sent now: says so when it replaced one written somewhere else. */
export function sentLater(trip: number, day: string, before: string) {
  const key = keyOf(trip, day);
  if (known.get(key)?.has(before) || now(key).includes(before)) return;
  toast(`${nice(day)} was also written somewhere else.`, () => both(key, before), 'Keep both');
}
/** Puts the earlier text back, above what is there now. */
function both(key: string, before: string) {
  set(key, [before, now(key).trim()].filter(Boolean).join('\n\n').slice(0, 10000));
  flushDiary();
}
