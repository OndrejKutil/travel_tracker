/* What the globe shows before anyone pressed a country on it. */
import type { Route } from '../globe/globe';

export const DEMO = ['CZ', 'PT', 'ES', 'GB', 'IS', 'FR', 'IT', 'GR', 'HR', 'MA'];
export const routesOf = (list: string[]): Route[] => list.slice(1).map((to, i) => ({ from: list[i], to }));
/** Whether the globe lies beside the text instead of under it. The same width as in landing.css. */
export const wide = (w: number) => w >= 1000;
