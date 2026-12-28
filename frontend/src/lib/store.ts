/* The state is plain mutable objects (state.ts, planner). After changing them, call update():
   the whole page redraws from them, synchronously, so focus and the map can be set right after. */
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export function createSignal() {
  let version = 0;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    subscribe,
    emit() {
      version++;
      flushSync(() => listeners.forEach(l => l()));
    },
    use: () => useSyncExternalStore(subscribe, () => version),
  };
}

const page = createSignal();
export const update = page.emit;
export const usePage = page.use;
/** Told after every change, also ones that draw nothing. */
export const onUpdate = page.subscribe;

const ids = new WeakMap<object, number>();
let next = 0;
/** A stable React key for an object that has no id yet. */
export const uidOf = (o: object) => {
  if (!ids.has(o)) ids.set(o, ++next);
  return ids.get(o)!;
};
