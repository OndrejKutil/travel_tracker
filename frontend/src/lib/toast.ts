/* One message at the bottom, with Undo when there is something to undo. */
import { createSignal } from './store';

export const toastSignal = createSignal();
export const current: { text: string; undo?: () => void; shown: boolean } = { text: '', shown: false };
let timer: ReturnType<typeof setTimeout>;

export function hideToast() {
  current.shown = false;
  toastSignal.emit();
}

export function toast(text: string, undo?: () => void) {
  Object.assign(current, { text, undo, shown: true });
  clearTimeout(timer);
  timer = setTimeout(hideToast, undo ? 9000 : 5000);
  toastSignal.emit();
}
