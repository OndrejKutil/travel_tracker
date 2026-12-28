/* The one map of the page. The part that draws is large, so it is fetched when a map is first shown;
   until then this remembers what it should show. */
import type { MapApi, MapEvents, Shown, Target } from '../map/map';
import { world } from '../map/world';
import { renderIfIdle } from './app';
import { el } from './dom';
import type { Place } from './types';

export type { MapPlace, Target, PlanPin, Leg } from '../map/map';

let root: HTMLElement | null = null;
let events: MapEvents;
let real: MapApi | null = null;
let opening = false;
const asked = { shown: null as Shown | null, target: null as Target | null, spot: null as Place | null, full: false };

export function startMap(where: HTMLElement, what: MapEvents) {
  root = where;
  events = what;
}

/** The countries and regions, which the lists need too. */
export const loadWorld = () =>
  world
    .load()
    .then(() => {
      if (!known) {
        known = true;
        renderIfIdle();
      }
    })
    .catch(() => {});
let known = false;

function trouble(text: string, button: string, act: () => void) {
  root!.querySelector('.map-trouble')?.remove();
  const box = el(
    'div',
    { class: 'map-trouble', role: 'alert' },
    el('p', {}, text),
    el(
      'button',
      {
        type: 'button',
        class: 'pill',
        onclick: () => {
          box.remove();
          act();
        },
      },
      button,
    ),
  );
  root!.append(box);
}
const fill = () => void real!.load().catch(() => trouble('The countries did not load.', 'Try again', fill));

async function open() {
  if (real || opening || !root) return;
  opening = true;
  try {
    const { createMap } = await import('../map/map');
    real = createMap(root, events);
  } catch {
    // The browser remembers a failed part, so only a fresh page can fetch it again.
    return trouble('The map did not load.', 'Reload the page', () => location.reload());
  }
  real.full(asked.full);
  if (asked.shown) real.show(asked.shown);
  real.focus(asked.target, true);
  real.spot(asked.spot);
  fill();
}

export const map = {
  show(next: Shown) {
    asked.shown = next;
    real?.show(next);
    void open();
  },
  focus(next: Target | null, quick?: boolean) {
    asked.target = next;
    real?.focus(next, quick);
  },
  spot(p: Place | null) {
    asked.spot = p;
    real?.spot(p);
  },
  full(on: boolean) {
    asked.full = on;
    real?.full(on);
  },
  zoom: (by: number) => real?.zoom(by),
  center: () => real?.center() ?? null,
  country: world.country,
  sides: world.sides,
  region: world.region,
  regions: world.regions,
  get raw() {
    return real?.raw;
  },
};
