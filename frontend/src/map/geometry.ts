/* Shaping the country and region data for a flat map. */
import { groups } from 'd3-array';
import { geoCentroid } from 'd3-geo';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';

export type Area = Feature<Polygon | MultiPolygon, any>;
export type Shape = Area & { id: string };

/* The country data draws French overseas regions as part of France; they have codes of their own. */
export function overseas(features: Area[]): Area[] {
  const region = ([x, y]: Position | [number, number]) =>
    x < -65 || (x > 60 && y > 0)
      ? 'FR'
      : x < -58
        ? y > 15.5
          ? 'GP'
          : 'MQ'
        : x < -50
          ? 'GF'
          : x > 50
            ? 'RE'
            : x > 40
              ? 'YT'
              : 'FR';
  return features.flatMap(f =>
    f.id !== 'FR'
      ? [f]
      : groups((f.geometry as MultiPolygon).coordinates, c =>
          region(geoCentroid({ type: 'Polygon', coordinates: c })),
        ).map(([id, coordinates]): Area => ({
          type: 'Feature',
          id,
          properties: {},
          geometry: { type: 'MultiPolygon', coordinates },
        })),
  );
}

/* A flat map needs shapes cut where they cross its left and right edge, and closed at the south pole. */
export function flat(geometry: Polygon | MultiPolygon): MultiPolygon {
  const side = (ring: Position[], keep: (x: number) => boolean, x: number) =>
    ring.flatMap((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const cut = [x, p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])];
      return keep(p[0]) ? (keep(q[0]) ? [p] : [p, cut]) : keep(q[0]) ? [cut] : [];
    });
  const out: Position[][][] = [];
  for (const [outer, ...holes] of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
    const ring = [outer[0]];
    for (const [x, y] of outer.slice(1)) {
      let v = x;
      while (v - ring.at(-1)![0] > 180) v -= 360;
      while (v - ring.at(-1)![0] < -180) v += 360;
      ring.push([v, y]);
    }
    if (Math.abs(ring.at(-1)![0] - ring[0][0]) > 180) ring.push([ring.at(-1)![0], -89], [ring[0][0], -89]);
    const crosses = ring.some(p => p[0] > 180 || p[0] < -180);
    if (!crosses) {
      out.push([[...ring, ring[0]], ...holes]);
      continue;
    }
    for (const by of [-360, 0, 360]) {
      const moved = ring.map(p => [p[0] + by, p[1]]);
      const part = side(
        side(moved, v => v >= -180, -180),
        v => v <= 180,
        180,
      );
      if (part.length > 2) out.push([[...part, part[0]], ...holes]);
    }
  }
  return { type: 'MultiPolygon', coordinates: out };
}

/* Even-odd test, so it does not matter which way the borders were drawn. */
export const inside = (rings: Position[][], [x, y]: [number, number]) =>
  rings.reduce((odd, r) => {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
        odd = !odd;
    return odd;
  }, false);
