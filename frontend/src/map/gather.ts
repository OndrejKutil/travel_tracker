/* Places whose dots would touch become one dot, until there is room for them. */
import { MercatorCoordinate } from 'maplibre-gl';
import type { MapPlace } from './types';

/** Closer than this, in pixels, two of the larger dots touch. */
const TOUCH = 18;
/** The dots are gathered anew at every quarter of a zoom step, so they do not flicker while the map moves. */
export const step = (zoom: number) => Math.floor(zoom * 4) / 4;

export interface Dot {
  /** Names the dot and says where it is: a city before anything else, then the place with
   *  the most visits, then the one listed first. */
  first: MapPlace;
  rest: MapPlace[];
}

const rank = (a: MapPlace, b: MapPlace) => +(b.kind === 'city') - +(a.kind === 'city') || b.visits - a.visits;

/** What an open trip is about stays apart, and so do ideas and places visited. */
export function gather(places: MapPlace[], zoom: number): Dot[] {
  const pixels = 512 * 2 ** step(zoom);
  const dots: (Dot & { x: number; y: number })[] = [];
  for (const p of [...places].sort(rank)) {
    const { x, y } = MercatorCoordinate.fromLngLat([p.lon, p.lat]);
    const dot =
      p.state !== 'on' &&
      dots.find(
        d => d.first.state === p.state && !d.first.plan === !p.plan && Math.hypot(d.x - x, d.y - y) * pixels < TOUCH,
      );
    if (dot) dot.rest.push(p);
    else dots.push({ first: p, rest: [], x, y });
  }
  return dots;
}

/** The zoom at which a dot has clearly come apart, or null when it never does. */
export function splitsAt({ first, rest }: Dot, zoom: number, most: number) {
  for (let z = step(zoom) + 0.25; z <= most; z += 0.25)
    if (gather([first, ...rest], z).length > 1) return Math.min(most, z + 0.75);
  return null;
}
