/* The one map of the page. The part that draws is large, so it is fetched when a map is first shown;
   until then this remembers what it should show. */
import type { MapApi, MapEvents, Shown, Target, View } from '../map/map';
import { world } from '../map/world';
import { renderIfIdle } from './app';
import { el } from './dom';
import type { Place, Point } from './types';

export type { MapPlace, Target, PlanPin, Leg, View } from '../map/map';

let root: HTMLElement | null = null;
let events: MapEvents;
let real: MapApi | null = null;
let opening = false;
const asked = {
  shown: null as Shown | null,
  target: null as Target | null,
  picked: false,
  spot: null as Place | null,
  full: false,
};
/* Beside the content the map stays where it is while the page scrolls, so one finger and the wheel can move it.
   Between the content it would catch everyone who only wants to scroll past. */
const beside = matchMedia('(min-width: 1000px)');
function gestures() {
  const { classList } = document.body;
  real?.free(asked.full || (beside.matches && (classList.contains('split') || classList.contains('staged'))));
}
beside.addEventListener('change', gestures);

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
  real[asked.picked ? 'focus' : 'frame'](asked.target, true);
  gestures();
  real.spot(asked.spot);
  fill();
}

export const map = {
  show(next: Shown) {
    asked.shown = next;
    real?.show(next);
    gestures();
    void open();
  },
  /** Shows what the screen is about. */
  frame(next: Target | null) {
    asked.target = next;
    asked.picked = false;
    real?.frame(next);
  },
  /** Goes to something that was picked. */
  focus(next: Target | null, quick?: boolean) {
    asked.target = next;
    asked.picked = true;
    real?.focus(next, quick);
  },
  /** New data came: frames it, unless someone moved the map. */
  settle(next: Target | null) {
    if (!real) asked.target = next;
    real?.settle(next);
  },
  /** Where the map is, when someone moved it there, and going back to that. */
  view: () => real?.view() ?? null,
  look: (at: View) => real?.look(at),
  uncover: (p: Point, card: DOMRect) => real?.uncover(p, card.top, card.right),
  spot(p: Place | null) {
    asked.spot = p;
    real?.spot(p);
  },
  full(on: boolean) {
    asked.full = on;
    real?.full(on);
    gestures();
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
