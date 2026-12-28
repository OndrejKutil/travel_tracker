/* What the globe shows to someone who is not signed in. */
import type { Route } from '../globe/globe';

export const DEMO = ['CZ', 'HR', 'GR', 'IT', 'FR', 'ES', 'MA', 'PT', 'GB', 'IS'];
export const routesOf = (list: string[]): Route[] => list.slice(1).map((to, i) => ({ from: list[i], to }));
/** Whether the globe lies beside the text instead of under it. The same width as in landing.css. */
export const wide = (w: number) => w >= 1000;
