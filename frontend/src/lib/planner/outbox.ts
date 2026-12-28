/* Changes made without a connection. They wait here, also when the page is closed, and are sent in their order.
   What was added gets a number of its own until the database gives it the real one. */
import { HttpError, Offline, rpc, SignedOut, signInTurn } from '../api';
import { storage } from '../storage';
import type { ListItem, PlanRow } from '../types';

type Args = Record<string, unknown>;
interface Job {
  name: string;
  args: Args;
  /** The number it goes by until it is saved. */
  temp?: number;
  /** It may have arrived although no answer came. */
  tried?: boolean;
}
interface Kept {
  user: string | null;
  jobs: Job[];
}

const KEY = 'travel.outbox';
const user = () => storage.get<string>('travel.user');
const jobs = () => {
  const kept = storage.get<Kept>(KEY);
  return kept?.user === user() ? kept.jobs : [];
};
const put = (list: Job[]) => storage.set(KEY, list.length ? { user: user(), jobs: list } : null);

/** Above every number the database will ever give. */
const FIRST = 9e15;
let last = 0;
const nextTemp = () => (last = Math.max(last + 1, FIRST + Date.now()));

const real = new Map<number, number>();
const renamed = <T>(x: T): T => {
  if (!real.size) return x;
  let text = JSON.stringify(x) ?? 'null';
  for (const [temp, id] of real) text = text.replaceAll(String(temp), String(id));
  return JSON.parse(text) as T;
};
/** With the real numbers of what was saved meanwhile. */
export const settledArgs = <T extends object>(args: T): T => renamed(args);

const isArrange = (j: Job) => j.name.endsWith('_arrange');
/** How many changes wait. Putting things in order counts only when nothing else changed. */
export const pending = () => {
  const all = jobs();
  return all.filter(j => !isArrange(j)).length || Math.min(all.length, 1);
};
export const waits = () => jobs().length > 0;
/** The rows with a change that is not sent yet. */
export const waitingIds = (name: 'travel_list_save' | 'travel_plan_save') =>
  new Set(
    jobs()
      .filter(j => j.name === name)
      .map(j => j.temp ?? ((j.args.p_id ?? (j.args.p as Args).id) as number)),
  );

const saves = (name: string) => name === 'travel_plan_save' || name === 'travel_list_save';
const idOf = (args: Args) => (args.p_id ?? (args.p as Args).id ?? null) as number | null;

/** Keeps a change for later and says what the database would have, as far as that is known. */
export function store(name: string, args: Args, tried: boolean): unknown {
  if (name === 'travel_list_fill' || name === 'travel_lists') throw new Offline();
  const all = jobs();
  if (name === 'travel_diary_save') {
    // Only the last text of a day matters.
    const i = all.findIndex(j => j.name === name && j.args.p_trip === args.p_trip && j.args.p_day === args.p_day);
    if (i >= 0) all.splice(i, 1);
  }
  if (saves(name)) {
    const id = idOf(args);
    const old = id != null && all.find(j => j.name === name && !j.tried && (j.temp ?? idOf(j.args)) === id);
    if (old) {
      // What is undefined was not changed, so it must not wipe what waits.
      const change = Object.entries(args.p as Args).filter(([k, v]) => k !== 'id' && v !== undefined);
      Object.assign(old.args.p as Args, Object.fromEntries(change));
      put(all);
      return id;
    }
    const temp = id == null ? nextTemp() : undefined;
    put([...all, { name, args, temp, tried }]);
    return id ?? temp;
  }
  put([...all, { name, args, tried }]);
  return null;
}

/** The numbers the page has, by kind: each kind counts from one. */
export type Known = Record<'list' | 'item' | 'stay' | 'transport', Set<number>>;
/** Something added may be there already when only its answer got lost. */
async function adopted(job: Job, all: Known): Promise<number | null> {
  const p = job.args.p as Args;
  if (job.name === 'travel_list_save') {
    const rows = await rpc<ListItem[]>('travel_lists');
    return (
      rows.find(x => !all.list.has(x.id) && x.trip === p.trip && x.list === p.list && x.title === p.title)?.id ?? null
    );
  }
  const plan = (await rpc<PlanRow[]>('travel_plans')).find(x => x.trip === job.args.p_trip);
  const type = job.args.p_type as 'item' | 'stay' | 'transport';
  const rows = (type === 'item' ? plan?.items : type === 'stay' ? plan?.stays : plan?.transport) ?? [];
  const keys =
    type === 'item' ? ['title', 'day'] : type === 'stay' ? ['name', 'check_in'] : ['from_name', 'to_name', 'leaves_on'];
  const row = (rows as unknown as Args[]).find(
    x => !all[type].has(x.id as number) && keys.every(k => x[k] === (p[k] ?? null)),
  );
  return (row?.id as number | undefined) ?? null;
}

export interface Sent {
  saved: number;
  refused: string[];
  /** Texts of the diary that a waiting one replaced. */
  diary: { trip: number; day: string; before: string }[];
}

let sending: Promise<Sent> | null = null;
/** Sends what waits. Stops, and keeps the rest, when the connection is gone again. */
export function sendAll(known: () => Known): Promise<Sent> {
  return (sending ??= work(known).finally(() => {
    sending = null;
  }));
}
async function work(known: () => Known): Promise<Sent> {
  const result: Sent = { saved: 0, refused: [], diary: [] };
  const turn = signInTurn();
  for (let job = jobs()[0]; job; job = jobs()[0]) {
    let answer: unknown;
    try {
      answer = job.temp && job.tried ? await adopted(job, known()) : null;
      if (answer == null) {
        if (!job.tried) put(jobs().map((j, i) => (i ? j : { ...j, tried: true })));
        answer = await rpc(job.name, job.args);
      }
    } catch (e) {
      if (turn !== signInTurn() || e instanceof SignedOut) throw new SignedOut();
      // Refused for good: trying again would not help, and would hold up the rest.
      if (!(e instanceof HttpError) || e.status >= 500 || e.status === 429) throw e;
      result.refused.push(e.message);
      put(jobs().slice(1));
      continue;
    }
    if (turn !== signInTurn()) throw new SignedOut();
    if (job.temp && typeof answer === 'number') real.set(job.temp, answer);
    if (job.name === 'travel_diary_save' && answer)
      result.diary.push({ trip: job.args.p_trip as number, day: job.args.p_day as string, before: answer as string });
    if (!isArrange(job)) result.saved++;
    put(renamed(jobs().slice(1)));
    if (job.temp) storage.set('travel.copy', renamed(storage.get('travel.copy')));
  }
  return result;
}

/** The account left this page. When the session ran out by itself, what waits is kept for the same person. */
export function forgetOutbox(expired: boolean) {
  real.clear();
  if (!expired) storage.set(KEY, null);
}
