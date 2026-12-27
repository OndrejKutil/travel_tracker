/* The one map of the page. Made at start-up, before anything is drawn. */
import { createMap, type MapApi, type MapEvents } from '../map/map';

export type { MapPlace, Target, PlanPin, Leg } from '../map/map';
export let map: MapApi;
export function startMap(root: HTMLElement, events: MapEvents) {
  map = createMap(root, events);
  return map;
}
