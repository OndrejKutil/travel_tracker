/* What to do for a trip and what to pack, and the person's own packing list, which belongs to no trip. */
import { load } from '../app';
import { HttpError, signInTurn } from '../api';
import { plural, today } from '../format';
import { uidOf, update } from '../store';
import { toast } from '../toast';
import type { ListItem, Trip } from '../types';
import { queue } from './line';
import { refresh, ui } from './screen';

export type ListName = ListItem['list'];

/** In their order. One that is not saved yet has an id below zero. */
let items: ListItem[] = [];
/** Changes that are not saved yet. */
const waiting = new Map<ListItem, Partial<ListItem>>();
const adding = new Set<ListItem>();
/** Ticked a moment ago: still in its place, so it can be seen and taken back. */
const leaving = new Set<ListItem>();
let timer: ReturnType<typeof setTimeout>;
let failed = false;
let last = 0;

export function loadLists(list?: ListItem[] | null) {
  const before = new Map(items.map(x => [x.id, x]));
  const unsaved = items.filter(x => x.id < 0);
  // The same objects stay, so what is open or can be undone still points at the right one.
  items = (list || []).map(x => {
    const old = before.get(x.id);
    return old ? Object.assign(old, x, waiting.get(old)) : x;
  });
  items.push(...unsaved);
}
/** The account left this page. */
export function forgetLists() {
  clearTimeout(timer);
  items = [];
  failed = false;
  for (const x of [waiting, adding, leaving]) x.clear();
}
export const knownItems = () => new Set(items.map(x => x.id));
const copy = () => ({ lists: items.filter(x => x.id > 0) });

export const keyOf = (x: ListItem) => `row:${uidOf(x)}`;
export const all = (trip: number | null, list: ListName) => items.filter(x => x.trip === trip && x.list === list);
export const open = (trip: number | null, list: ListName) => all(trip, list).filter(x => !x.done || leaving.has(x));
export const done = (trip: number | null, list: ListName) => all(trip, list).filter(x => x.done && !leaving.has(x));
export const left = (trip: number | null, list: ListName) => all(trip, list).filter(x => !x.done).length;
export const due = (t: Trip) => open(t.id, 'todo').filter(x => x.due && x.due <= today());
export const unsaved = (x: ListItem) => x.id < 0 && !adding.has(x);

/* ---------- saving ---------- */
function trouble(e: Error, turn: number) {
  if (turn !== signInTurn()) return false;
  failed = true;
  toast(`Not saved: ${e.message}`, flushLists, 'Try again');
  update();
  return true;
}
/** Order and removing: when it fails, the page goes back to what the database has. */
const send = <T>(name: string, args: () => object | null) => {
  const turn = signInTurn();
  return queue<T>(name, args, copy).catch((e: Error) => {
    if (turn !== signInTurn()) return null;
    toast(`Not saved: ${e.message}`);
    setTimeout(() => void load());
    return null;
  });
};

function post(x: ListItem) {
  const turn = signInTurn();
  adding.add(x);
  const args = () => {
    if (!items.includes(x)) return null;
    waiting.delete(x);
    const { trip, list, title, done, due } = x;
    return { p_id: null, p: { trip, list, title: title.trim(), done, due } };
  };
  const take = (id: number | null) => {
    if (id) x.id = id;
    return copy();
  };
  queue<number>('travel_list_save', args, take).then(
    () => {
      adding.delete(x);
      failed = false;
      if (turn === signInTurn()) update();
    },
    (e: Error) => {
      adding.delete(x);
      if (items.includes(x)) trouble(e, turn);
    },
  );
}
export function flushLists() {
  clearTimeout(timer);
  const changes = [...waiting];
  waiting.clear();
  for (const x of items) if (unsaved(x)) post(x);
  for (const [x, p] of changes) {
    const turn = signInTurn();
    const args = () => (x.id > 0 ? { p_id: x.id, p: { ...p, title: p.title?.trim() || undefined } } : null);
    queue('travel_list_save', args, copy).then(
      () => {
        failed = false;
      },
      (e: Error) => {
        // Removed somewhere else meanwhile: there is nothing to save it to.
        if (e instanceof HttpError && e.code === 'P0002') {
          toast('Not saved: it was removed somewhere else.');
          return void load();
        }
        if (trouble(e, turn)) waiting.set(x, { ...p, ...waiting.get(x) });
      },
    );
  }
}
export const listsUnsaved = () => failed;

/* ---------- changes ---------- */
export function add(trip: number | null, list: ListName, title: string) {
  const x: ListItem = { id: --last, trip, list, title: title.trim().slice(0, 200), done: false, due: null };
  items.push(x);
  post(x);
  update();
  return x;
}
/** Typing saves a moment after it stops. */
export function change(x: ListItem, part: Partial<ListItem>) {
  Object.assign(x, part);
  waiting.set(x, { ...waiting.get(x), ...part });
  clearTimeout(timer);
  timer = setTimeout(flushLists, 700);
  update();
}

/** Ticked somewhere else than on the page: in a widget of the iPhone app. */
export function setDone(id: number, done: boolean) {
  const x = items.find(y => y.id === id);
  if (!x || x.done === done) return;
  change(x, { done });
  flushLists();
}

/** The one to focus once this one is gone. */
function neighbour(x: ListItem) {
  const list = open(x.trip, x.list);
  const i = list.indexOf(x);
  return list[i + 1] ?? list[i - 1];
}
export function tick(x: ListItem) {
  if (x.done) leaving.delete(x);
  else leaving.add(x);
  change(x, { done: !x.done });
  flushLists();
  if (!x.done) return;
  setTimeout(() => {
    if (!leaving.has(x)) return;
    // The keyboard goes on with the next one.
    const boxes = () => [...document.querySelectorAll<HTMLElement>('[role=checkbox]')];
    const at =
      document.activeElement?.id === `check-${keyOf(x)}` ? boxes().indexOf(document.activeElement as HTMLElement) : -1;
    leaving.delete(x);
    update();
    if (at >= 0) (boxes()[at] ?? boxes().at(-1) ?? document.getElementById('main'))?.focus({ preventScroll: true });
  }, 700);
}

export function reorder(x: ListItem, index: number) {
  const rest = open(x.trip, x.list).filter(y => y !== x);
  rest.splice(index, 0, x);
  const group = [...rest, ...all(x.trip, x.list).filter(y => !rest.includes(y))];
  items = [...items.filter(y => !group.includes(y)), ...group];
  void send('travel_list_arrange', () => ({ p_ids: group.map(y => y.id).filter(id => id > 0) }));
  refresh();
}
/** A row was let go: over its own list, at this place. */
export function dropRow(key: string, index: number | null) {
  const x = items.find(y => keyOf(y) === key);
  if (x && index != null) reorder(x, index);
}

function mark(list: ListItem[], gone: boolean) {
  void send('travel_list_set_deleted', () => {
    const ids = list.map(x => x.id).filter(id => id > 0);
    return ids.length ? { p_ids: ids, p_deleted: gone } : null;
  });
}
export function remove(x: ListItem) {
  flushLists();
  const next = neighbour(x);
  ui.open = null;
  ui.focus = next ? `head-${keyOf(next)}` : `add-${x.list}`;
  const at = items.indexOf(x);
  items = items.filter(y => y !== x);
  mark([x], true);
  refresh();
  toast(`Removed ${x.title}`, () => {
    if (!items.some(y => y.id === x.id)) items.splice(at, 0, x);
    if (unsaved(x)) post(x);
    mark([x], false);
    refresh();
  });
}

/* ---------- the packing list to reuse ---------- */
const same = (x: ListItem) => x.title.trim().toLowerCase();
/** What one packing list has and the other does not. */
export function lacks(from: number | null, to: number | null) {
  const there = new Set(all(to, 'packing').map(same));
  return all(from, 'packing').filter(x => !there.has(same(x)));
}
const undoable = (ids: number[], text: string) => {
  const list = items.filter(x => ids.includes(x.id));
  toast(text, () => {
    items = items.filter(x => !list.includes(x));
    mark(list, true);
    refresh();
  });
};
/** Puts the reusable list into the trip. */
export async function fill(t: Trip) {
  const turn = signInTurn();
  const ids = await send<number[]>('travel_list_fill', () => ({ p_trip: t.id }));
  const list = ids && (await send<ListItem[]>('travel_lists', () => ({})));
  if (!ids || !list || turn !== signInTurn()) return;
  loadLists(list);
  refresh();
  if (ids.length) undoable(ids, `Added ${plural(ids.length, 'thing')} from your list`);
  else toast('Everything from your list is already here');
}
/** Puts what the trip has into the reusable list. */
export function keepForNextTime(t: Trip) {
  const list = lacks(t.id, null).map(x => add(null, 'packing', x.title));
  refresh();
  toast(`Copied ${plural(list.length, 'thing')} to your packing list`, () => {
    items = items.filter(x => !list.includes(x));
    mark(list, true);
    refresh();
  });
}
