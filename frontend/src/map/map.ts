/* The map: a real one (OpenFreeMap tiles, hills from Mapzen) in the page's colours, with the
   visited countries, places and routes on top. Knows nothing about loading or forms. */
import { max, maxIndex, median, min, range } from 'd3-array';
import { geoArea, geoBounds, geoContains, geoInterpolate } from 'd3-geo';
import * as gl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, Polygon, Position } from 'geojson';
import { flat, inside, overseas, type Area, type Shape } from './geometry';
import { describe, NAMED } from './describe';
import { house, marker, pin } from './icons';
import { C, STYLE } from './style';
import type { MapEvents, Shown, Target } from './types';
import type { Place, Point } from '../lib/types';

gl.setWorkerUrl(workerUrl);

export type * from './types';

const collection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });
const pointAt = (p: Point, properties: Record<string, unknown> = {}): Feature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
});
const ringsOf = (f: Area) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);

export type MapApi = ReturnType<typeof createMap>;

export function createMap(root: HTMLElement, events: MapEvents) {
  const { onCountry, onRegion, onPlace, onPlan, onSpot, onHome, tipText } = events;
  let map: gl.Map;
  let shapes: Shape[] = [];
  let regions: Area[] = [];
  let ready = false;
  let last: Shown | null = null;
  let wanted: Target | null = null;
  let full = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  try {
    map = new gl.Map({
      container: root,
      style: STYLE,
      center: [12, 30],
      zoom: 1.5,
      maxZoom: 17,
      renderWorldCopies: false,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      cooperativeGestures: true,
      fadeDuration: still.matches ? 0 : 200,
    });
  } catch {
    root.textContent = 'This browser cannot draw the map.';
    root.className = 'nomap';
    return noMap();
  }
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new gl.AttributionControl({ compact: true }), 'bottom-right');

  // On a small map the credits fold into their button once they were shown.
  map.once('idle', () =>
    setTimeout(() => {
      if (root.clientWidth < 600)
        root.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    }, 1500),
  );

  const start = new Promise<void>(done =>
    map.on('style.load', () => {
      const states = [
        ['', C.ink, C.sea],
        ['on', C.blue, C.sea],
        ['dim', '#8a96a4', C.sea],
        ['plan', C.wish, C.sea],
      ];
      for (const shape of ['city', 'peak'] as const)
        for (const [state, fill, stroke] of states)
          map.addImage(`${shape}-${state}`, marker(shape, fill, stroke), { pixelRatio: 2 });
      map.addImage('peak-base', marker('peak', '#d5dde6', C.sea), { pixelRatio: 2.6 });
      for (const tone of ['num', 'bed', 'opt', 'dot'] as const)
        map.addImage(`pin-${tone}`, pin(tone), { pixelRatio: 2 });
      map.addImage('home', house(), { pixelRatio: 2 });
      done();
    }),
  );

  const near = (e: gl.MapMouseEvent) =>
    map.queryRenderedFeatures(
      [
        [e.point.x - 9, e.point.y - 9],
        [e.point.x + 9, e.point.y + 9],
      ],
      { layers: ['plan', 'home', 'mine', ...NAMED] },
    );
  const country = ([lon, lat]: [number, number]) => shapes.find(s => geoContains(s, [lon, lat]))?.id || null;
  const inRegions = () => !!last?.regions && !full && map.getZoom() < 9;
  const regionAt = (p: [number, number]) =>
    (regions.find(f => ringsOf(f).some(c => inside(c, p)))?.id as string | undefined) || null;
  const around = (p: Point) =>
    [0, 45, 90, 135, 180, 225, 270, 315]
      .map(a => (a * Math.PI) / 180)
      .map((a): [number, number] => [
        p.lon + (Math.cos(a) * 0.045) / Math.cos((p.lat * Math.PI) / 180),
        p.lat + Math.sin(a) * 0.045,
      ]);

  map.on('click', e => {
    const hit = near(e);
    const mine = hit.find(f => f.layer.id === 'mine');
    const at: [number, number] = [e.lngLat.lng, e.lngLat.lat];
    const planned = hit.find(f => f.layer.id === 'plan');
    if (planned) return onPlan(planned.properties.key);
    if (mine && onPlace(mine.properties.key)) return;
    if (!mine && hit.some(f => f.layer.id === 'home')) return onHome();
    const named = NAMED.map(l => hit.find(f => f.layer.id === l)).find(Boolean);
    if (inRegions() && onRegion(regionAt(at))) return;
    if (named) return onSpot(describe(named, e.lngLat));
    const far = map.getZoom() < 6 && !full;
    if (far && onCountry(country(at))) return;
    onSpot(
      far
        ? null
        : {
            city: '',
            country: null,
            kind: 'other',
            what: '',
            elevation: null,
            lon: +at[0].toFixed(5),
            lat: +at[1].toFixed(5),
          },
    );
  });

  function tip(e?: gl.MapMouseEvent) {
    const el = document.getElementById('tip')!;
    const hit = e && near(e);
    const mine = hit?.find(f => f.layer.id === 'mine');
    let say = '';
    if (e && hit) {
      const at: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      if (hit.some(f => f.layer.id === 'plan')) say = '';
      else if (mine) say = tipText.place(mine.properties.key);
      else if (hit.some(f => f.layer.id === 'home')) say = tipText.home();
      else if (inRegions() && regionAt(at)) say = tipText.region(regionAt(at)!);
      else if (map.getZoom() < 6 && !hit.length) say = tipText.country(country(at));
    }
    map.getCanvas().style.cursor = hit?.length || say ? 'pointer' : '';
    el.hidden = !say;
    if (!say) return;
    el.textContent = say;
    const o = e!.originalEvent;
    el.style.left = `${Math.min(innerWidth - el.offsetWidth - 8, o.clientX + 14)}px`;
    el.style.top = `${Math.max(8, o.clientY - 40)}px`;
  }
  let waiting = 0;
  map.on('mousemove', e => {
    if (!waiting)
      waiting = requestAnimationFrame(() => {
        waiting = 0;
        if (!map.isMoving()) tip(e);
      });
  });
  map.on('mouseout', () => tip());
  map.on('movestart', () => tip());

  const source = (id: string) => map.getSource(id) as gl.GeoJSONSource;

  function paint() {
    if (!ready || !last) return;
    const { places, legs, colours, both = [], home } = last;
    const by = (k: string) => shapes.map(s => s.id).filter(id => id && colours(id) === k);
    const fill: unknown[] = ['match', ['get', 'id']];
    const tones = [
      ['been', C.been],
      ['calm', C.calm],
      ['dim', C.dim],
      ['idea', C.want],
      ['ideaCalm', C.wantCalm],
    ];
    for (const [k, c] of tones) {
      const ids = by(k);
      if (ids.length) fill.push(ids, c);
    }
    map.setPaintProperty('countries', 'fill-color', fill.length > 2 ? ([...fill, C.land] as any) : C.land);
    for (const id of ['regions', 'region-line'])
      map.setLayoutProperty(id, 'visibility', last.regions ? 'visible' : 'none');
    if (last.regions)
      map.setPaintProperty(
        'regions',
        'fill-color',
        last.regions.length ? (['match', ['get', 'id'], last.regions, C.been, C.land] as any) : C.land,
      );
    map.setFilter('want', ['in', ['get', 'id'], ['literal', both]]);
    source('mine').setData(
      collection(
        places.map(p =>
          pointAt(p, {
            key: p.key,
            name: p.city,
            state: p.state,
            plan: !!p.plan,
            icon: `${p.kind === 'peak' ? 'peak' : 'city'}-${p.plan ? 'plan' : p.state}`,
            order: (p.state === 'on' ? 100 : p.state === 'dim' ? 0 : 50) + p.visits,
          }),
        ),
      ),
    );
    source('plan').setData(
      collection(
        (last.plan || []).map((p, i) =>
          pointAt(p, {
            key: p.key,
            name: p.name,
            tone: p.tone,
            label: p.label,
            order: p.tone === 'bed' ? -1 : 500 - i,
          }),
        ),
      ),
    );
    source('home').setData(collection(home ? [pointAt(home)] : []));
    const lines = legs.map(([a, b]) => {
      const plane = b.arrived_by === 'plane';
      const at = geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
      const coordinates: Position[] = plane
        ? range(0, 65).map(i => at(i / 64))
        : [
            [a.lon, a.lat],
            [b.lon, b.lat],
          ];
      return { plane, coordinates };
    });
    source('legs').setData(
      collection(
        lines.flatMap(({ plane, coordinates }) => {
          // Split where a route crosses the edge of the map.
          const parts: Position[][] = [[]];
          for (const c of coordinates) {
            const prev = parts.at(-1)!.at(-1);
            if (prev && Math.abs(prev[0] - c[0]) > 180) parts.push([]);
            parts.at(-1)!.push(c);
          }
          return parts
            .filter(p => p.length > 1)
            .map((part): Feature => ({
              type: 'Feature',
              properties: { plane },
              geometry: { type: 'LineString', coordinates: part },
            }));
        }),
      ),
    );
  }

  /* A country is framed by its largest piece, so France does not include French Guiana. */
  function mainland(code: string) {
    const s = shapes.find(x => x.id === code);
    if (!s) return null;
    const parts: Polygon[] = ringsOf(s).map(coordinates => ({ type: 'Polygon', coordinates }));
    return geoBounds(parts[maxIndex(parts, p => geoArea(p))]);
  }

  function go(quick?: boolean) {
    if (!ready || !root.clientWidth) return;
    map.resize();
    const corners: [number, number][] = (wanted?.points || []).map(p => [p.lon, p.lat]);
    for (const c of wanted?.countries || []) {
      const b = mainland(c);
      if (b) corners.push(...b);
    }
    const move = { duration: quick || still.matches || document.hidden ? 0 : 1100, maxZoom: wanted?.most || 6 };
    for (const r of regions)
      if (wanted?.region === r.id) corners.push(...(ringsOf(r).flatMap(c => c[0]) as [number, number][]));
    if (!corners.length)
      return void map.fitBounds(
        [
          [-125, -45],
          [160, 70],
        ],
        move,
      );
    const lons = corners.map(c => c[0]);
    const lats = corners.map(c => c[1]);
    // On a phone the whole world is too small to read, so start where most places are.
    if (wanted!.overview && root.clientWidth < 600 && max(lons)! - min(lons)! > 90)
      return void map.easeTo({ center: [median(lons)!, median(lats)!], zoom: 2.4, duration: move.duration });
    const pad = Math.min(root.clientWidth, root.clientHeight) * 0.13 + 12;
    map.fitBounds(
      [
        [min(lons)!, min(lats)!],
        [max(lons)!, max(lats)!],
      ],
      { ...move, padding: { top: pad + 24, bottom: pad, left: pad, right: pad } },
    );
  }

  return {
    async load(url: string, regionsUrl?: string) {
      const json = (u: string) => fetch(u).then(r => r.json());
      const [topo, areas] = await Promise.all([
        json(url),
        regionsUrl ? json(regionsUrl).catch(() => null) : null,
        start,
      ]);
      if (areas) {
        regions = areas.features;
        source('regions').setData(areas);
      }
      const world = feature(topo, topo.objects.countries) as unknown as FeatureCollection;
      shapes = overseas(world.features as Area[]).filter(s => s.id) as Shape[];
      source('countries').setData(
        collection(shapes.map(s => ({ type: 'Feature', properties: { id: s.id }, geometry: flat(s.geometry) }))),
      );
      ready = true;
      paint();
      go(true);
    },
    show(next: Shown) {
      last = next;
      paint();
    },
    focus(next: Target | null, quick?: boolean) {
      wanted = next;
      go(quick);
    },
    zoom(by: number) {
      map.easeTo({ zoom: map.getZoom() + by, duration: still.matches ? 0 : 250 });
    },
    full(on: boolean) {
      full = on;
      if (on) map.cooperativeGestures.disable();
      else map.cooperativeGestures.enable();
      map.resize();
    },
    spot(p: Place | null) {
      if (ready) source('spot').setData(collection(p ? [pointAt(p as Point)] : []));
    },
    country: (p: Point) => country([p.lon, p.lat]),
    sides: (p: { lat: number | null; lon: number | null }) =>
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
    region: (p: { lat: number | null; lon: number | null }) =>
      p.lat == null
        ? null
        : regionAt([p.lon!, p.lat]) ||
          around(p as Point)
            .map(regionAt)
            .find(Boolean) ||
          null,
    regions: () => regions.map(r => ({ id: r.id as string, name: r.properties.name as string })),
    center() {
      const c = map.getCenter();
      return map.getZoom() > 4 ? { lat: c.lat, lon: c.lng } : null;
    },
    raw: map as gl.Map | undefined,
  };
}

/* Without WebGL the page works, only without the map. */
function noMap() {
  return {
    load: async (_url: string, _regionsUrl?: string) => {},
    show(_next: Shown) {},
    focus(_next: Target | null, _quick?: boolean) {},
    zoom(_by: number) {},
    full(_on: boolean) {},
    spot(_p: Place | null) {},
    country: (_p: Point) => null as string | null,
    sides: (_p: { lat: number | null; lon: number | null }) => [] as string[],
    region: (_p: { lat: number | null; lon: number | null }) => null as string | null,
    regions: () => [] as { id: string; name: string }[],
    center: () => null as Point | null,
    raw: undefined as gl.Map | undefined,
  };
}
