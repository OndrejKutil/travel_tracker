/* Trip forms with something typed in them. They are kept in the browser until they are saved or given up,
   so they outlive a closed page. Each has the address of its form, like /new or /edit/12. */
import { storage } from './storage';
import type { Draft } from './types';

const KEY = 'travel.forms';
interface Kept {
  user: string | null;
  forms: Record<string, Draft>;
}
const user = () => storage.get<string>('travel.user');
const all = () => {
  const kept = storage.get<Kept>(KEY);
  return kept?.user === user() ? kept.forms : {};
};
const put = (forms: Record<string, Draft>) =>
  storage.set(KEY, Object.keys(forms).length ? { user: user(), forms } : null);

export const keepForm = (address: string, draft: Draft) => put({ ...all(), [address]: draft });
export function dropForm(address: string) {
  const { [address]: gone, ...rest } = all();
  if (gone) put(rest);
}
export const keptForm = (address: string): Draft | undefined => all()[address];
export const keptForms = () => Object.entries(all());
/** The account left this page. When the session ran out by itself, they wait for the same person. */
export const forgetForms = (expired: boolean) => {
  if (!expired) storage.set(KEY, null);
};
