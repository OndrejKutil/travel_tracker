/* Changes go to the database one after another, so their order is kept. */
import { keep } from '../app';
import { rpc } from '../api';

let busy = 0;
let sent = 0;
let line: Promise<unknown> = Promise.resolve();
/** How many changes were sent so far, to notice one that happened meanwhile. */
export const sends = () => sent;
export const settled = () => line;
/** How many are on their way. */
export const onTheWay = () => busy;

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
    return now && rpc<T>(name, now);
  });
  line = job.catch(() => {});
  return job
    .then(r => {
      keep(copy(r));
      return r;
    })
    .finally(() => {
      busy--;
    });
}
