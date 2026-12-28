/* One message at the bottom, with a button when there is something to undo or try again. */
import { createSignal } from './store';

export const toastSignal = createSignal();
export const current: { text: string; act?: () => void; label: string; shown: boolean } = {
  text: '',
  label: 'Undo',
  shown: false,
};
let timer: ReturnType<typeof setTimeout>;

export function hideToast() {
  clearTimeout(timer);
  current.shown = false;
  toastSignal.emit();
}
/** It stays while someone is pointing at it or has the button focused. */
export const holdToast = () => clearTimeout(timer);
export function letToastGo() {
  clearTimeout(timer);
  if (current.shown) timer = setTimeout(hideToast, current.act ? 9000 : 5000);
}

export function toast(text: string, act?: () => void, label = 'Undo') {
  Object.assign(current, { text, act, label, shown: true });
  letToastGo();
  toastSignal.emit();
}
