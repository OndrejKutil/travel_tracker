/* The countries and the Czech regions, and which one a point is in. Works without the map. */
import { geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import type { FeatureCollection } from 'geojson';
import { inside, overseas, type Area, type Shape } from './geometry';
import type { MaybePoint, Point } from '../lib/types';

let shapes: Shape[] = [];
let regions: Area[] = [];
let loading: Promise<void> | null = null;

const json = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
async function read() {
  const [topo, areas] = await Promise.all([json('/countries.json'), json('/regions-cz.json').catch(() => null)]);
  if (areas) regions = areas.features;
  const world = feature(topo, topo.objects.countries) as unknown as FeatureCollection;
  shapes = overseas(world.features as Area[]).filter(s => s.id) as Shape[];
}

export const ringsOf = (f: Area) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
const country = ([lon, lat]: [number, number]) => shapes.find(s => geoContains(s, [lon, lat]))?.id || null;
const regionAt = (p: [number, number]) =>
  (regions.find(f => ringsOf(f).some(c => inside(c, p)))?.id as string | undefined) || null;
const around = (p: Point) =>
  [0, 45, 90, 135, 180, 225, 270, 315]
    .map(a => (a * Math.PI) / 180)
    .map((a): [number, number] => [
      p.lon + (Math.cos(a) * 0.045) / Math.cos((p.lat * Math.PI) / 180),
      p.lat + Math.sin(a) * 0.045,
    ]);

export const world = {
  /** Once; after a failure the next call tries again. */
  load: () =>
    (loading ??= read().catch((e: unknown) => {
      loading = null;
      throw e;
    })),
  shapes: () => shapes,
  areas: () => regions,
  regionAt,
  country: (p: Point) => country([p.lon, p.lat]),
  /** Every country within a few kilometres. */
  sides: (p: MaybePoint) =>
    p.lat == null
      ? []
      : [
          ...new Set(
            around(p as Point)
              .map(country)
              .filter((c): c is string => !!c),
          ),
        ],
  // A border peak marked just across the line still belongs to the nearest region.
  region: (p: MaybePoint) =>
    p.lat == null
      ? null
      : regionAt([p.lon!, p.lat]) ||
        around(p as Point)
          .map(regionAt)
          .find(Boolean) ||
        null,
  regions: () => regions.map(r => ({ id: r.id as string, name: r.properties.name as string })),
};
