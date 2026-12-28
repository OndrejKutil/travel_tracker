/* Changes go to the database one after another, so their order is kept. Without a connection they wait in the outbox. */
import { keep, wentOffline } from '../app';
import { Offline, rpc } from '../api';
import { settledArgs, store, waits } from './outbox';

let busy = 0;
let sent = 0;
let line: Promise<unknown> = Promise.resolve();
/** How many changes were sent so far, to notice one that happened meanwhile. */
export const sends = () => sent;
export const settled = () => line;
/** How many are on their way. */
export const onTheWay = () => busy;

async function sendOrStore<T>(name: string, args: object): Promise<T> {
  const later = (tried: boolean) => {
    const answer = store(name, settledArgs(args) as Record<string, unknown>, tried) as T;
    wentOffline();
    return answer;
  };
  // What waits goes first, so this one gets in line behind it.
  if (!navigator.onLine || waits()) return later(false);
  try {
    return await rpc<T>(name, settledArgs(args));
  } catch (e) {
    if (e instanceof Offline) return later(true);
    throw e;
  }
}

/** `args` may be a function, asked when its turn comes; null then means there is nothing to send any more.
    `copy` is what to keep for when the database cannot be reached,
    with the answer in it. */
export function queue<T>(
  name: string,
  args: object | (() => object | null),
  copy: (answer: T | null) => Parameters<typeof keep>[0],
): Promise<T | null> {
  busy++;
  sent++;
  const job = line.then(() => {
    const now = typeof args === 'function' ? (args as () => object | null)() : args;
    return now && sendOrStore<T>(name, now);
  });
  line = job.catch(() => {});
  return job
    .then(r => {
      keep(settledArgs(copy(r)));
      return r;
    })
    .finally(() => {
      busy--;
    });
}
