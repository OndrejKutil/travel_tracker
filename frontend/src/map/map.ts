/* The map: a real one (OpenFreeMap tiles, hills from Mapzen) in the page's colours, with the
   visited countries, places and routes on top. Knows nothing about loading or forms. */
import { max, maxIndex, median, min, minIndex, range, sum } from 'd3-array';
import { geoArea, geoBounds, geoInterpolate } from 'd3-geo';
import { crowd } from './crowd';
import * as gl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { Feature, FeatureCollection, Polygon, Position } from 'geojson';
import { flat } from './geometry';
import { describe, NAMED } from './describe';
import { gather, splitsAt, step, type Dot } from './gather';
import { house, marker, pin } from './icons';
import { C, STYLE } from './style';
import type { MapEvents, Shown, Target, View } from './types';
import { ringsOf, world } from './world';
import type { Place, Point } from '../lib/types';

gl.setWorkerUrl(workerUrl);

export type * from './types';

const collection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });
const pointAt = (p: Point, properties: Record<string, unknown> = {}): Feature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
});

export type MapApi = ReturnType<typeof createMap>;

export function createMap(root: HTMLElement, events: MapEvents) {
  const { onCountry, onRegion, onPlace, onPlan, onSpot, onHome, tipText } = events;
  let map: gl.Map;
  let ready = false;
  let last: Shown | null = null;
  let wanted: Target | null = null;
  let spotted: Place | null = null;
  let full = false;
  /** Whether someone moved the map since it was last framed; then nothing but asking moves it again. */
  let moved = false;
  let framed = '';
  let painted = '';
  let dots: Dot[] = [];
  let dotsAt = NaN;
  let goal: number | null = null; // where the zoom buttons are heading
  let touched = -Infinity;
  let pressed: gl.Point | null = null; // its name is not said again until the pointer moves away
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
      // The style loads again after the browser took the graphics card away; the map then still has its pictures.
      if (map.hasImage('home')) return;
      const states = [
        ['', C.ink, C.sea],
        ['on', C.blue, C.sea],
        ['dim', '#8a96a4', C.sea],
        ['plan', C.wish, C.sea],
      ];
      for (const shape of ['city', 'peak'] as const)
        for (const [state, fill, stroke] of states) {
          map.addImage(`${shape}-${state}`, marker(shape, fill, stroke), { pixelRatio: 2 });
          map.addImage(`${shape}-${state}-more`, marker(shape, fill, stroke, 1.5), { pixelRatio: 2 });
        }
      map.addImage('peak-base', marker('peak', '#d5dde6', C.sea), { pixelRatio: 2.6 });
      for (const tone of ['num', 'bed', 'opt', 'dot'] as const)
        map.addImage(`pin-${tone}`, pin(tone), { pixelRatio: 2 });
      map.addImage('home', house(), { pixelRatio: 2 });
      done();
    }),
  );

  /* What is under the pointer, the nearest pin first: pins may lie on each other. A pin's name counts as the pin. */
  const PINS = ['plan', 'home', 'mine'];
  const near = (e: gl.MapMouseEvent) => {
    const { x, y } = e.point;
    const hit = map.queryRenderedFeatures(
      [
        [x - 9, y - 9],
        [x + 9, y + 9],
      ],
      { layers: [...PINS, ...NAMED] },
    );
    const away = (f: gl.MapGeoJSONFeature) => {
      const p = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
      return Math.hypot(p.x - x, p.y - y);
    };
    const pins = hit.filter(f => PINS.includes(f.layer.id));
    if (pins.length) {
      const first = pins[minIndex(pins, away)];
      return [first, ...hit.filter(f => f !== first)];
    }
    const names = map.queryRenderedFeatures(e.point, { layers: ['mine-name', 'plan-name'] });
    return [...names, ...hit];
  };
  const isMine = (f: gl.MapGeoJSONFeature) => f.layer.id === 'mine' || f.layer.id === 'mine-name';
  const isPlan = (f: gl.MapGeoJSONFeature) => f.layer.id === 'plan' || f.layer.id === 'plan-name';
  const country = ([lon, lat]: [number, number]) => world.country({ lon, lat });
  const { regionAt } = world;
  const inRegions = () => !!last?.regions && !full && map.getZoom() < 9;

  map.on('click', e => {
    tip();
    pressed = e.point;
    const hit = near(e);
    const mine = hit.find(isMine);
    const at: [number, number] = [e.lngLat.lng, e.lngLat.lat];
    const planned = hit.find(isPlan);
    if (planned) return onPlan(planned.properties.key);
    if (mine && (split(mine.properties.key) || onPlace(mine.properties.key))) return;
    if (!mine && hit.some(f => f.layer.id === 'home')) return onHome();
    const named = NAMED.map(l => hit.find(f => f.layer.id === l)).find(Boolean);
    const region = inRegions() ? regionAt(at) : null;
    if (onRegion(region)) return;
    if (named) return onSpot(describe(named, e.lngLat));
    const far = map.getZoom() < 6 && !full && !region;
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
    const mine = hit?.find(isMine);
    let say = '';
    if (e && hit) {
      const at: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      if (hit.some(isPlan)) say = '';
      else if (mine) say = tipText.place(mine.properties.key, mine.properties.more);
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
  // After a tap the browser also reports a mouse that is not there; its name would stay on the screen.
  map.on('touchstart', () => {
    touched = performance.now();
    tip();
  });
  map.on('touchend', () => (touched = performance.now()));
  map.on('mousemove', e => {
    if (performance.now() - touched < 1000) return;
    if (pressed && pressed.dist(e.point) > 3) pressed = null;
    if (!waiting)
      waiting = requestAnimationFrame(() => {
        waiting = 0;
        if (!map.isMoving() && !pressed) tip(e);
      });
  });
  map.on('mouseout', () => tip());
  map.on('movestart', e => {
    tip();
    if ((e as { originalEvent?: Event }).originalEvent) {
      moved = true;
      goal = null;
    }
  });
  map.on('moveend', () => (goal = null));
  // A map nobody moved is framed again when its size changes.
  const size = () => `${root.clientWidth}x${root.clientHeight}`;
  let settling: ReturnType<typeof setTimeout>;
  map.on('resize', () => {
    clearTimeout(settling);
    if (moved || !framed || size() === framed) return;
    settling = setTimeout(() => {
      if (!moved && root.clientWidth && size() !== framed) go(true);
    }, 150);
  });

  /** Zooms in on a dot of several places until they come apart. */
  function split(key: string) {
    const dot = dots.find(d => d.first.key === key);
    const zoom = dot?.rest.length ? splitsAt(dot, map.getZoom(), map.getMaxZoom()) : null;
    if (!dot || zoom == null) return false;
    const all = [dot.first, ...dot.rest];
    const middle = (of: (p: Point) => number) => (min(all, of)! + max(all, of)!) / 2;
    moved = true;
    map.easeTo({ center: [middle(p => p.lon), middle(p => p.lat)], zoom, duration: still.matches ? 0 : 700 });
    return true;
  }

  const source = (id: string) => map.getSource(id) as gl.GeoJSONSource;

  function drawPlaces() {
    dotsAt = step(map.getZoom());
    dots = gather(last!.places, dotsAt);
    source('mine').setData(
      collection(
        dots.map(({ first: p, rest }) =>
          pointAt(p, {
            key: p.key,
            name: p.city,
            state: p.state,
            plan: !!p.plan,
            more: rest.length,
            icon: `${p.kind === 'peak' ? 'peak' : 'city'}-${p.plan ? 'plan' : p.state}${rest.length ? '-more' : ''}`,
            order: (p.state === 'on' ? 100 : p.state === 'dim' ? 0 : 50) + (sum(rest, r => r.visits) + p.visits),
          }),
        ),
      ),
    );
  }
  map.on('zoom', () => {
    if (ready && last && step(map.getZoom()) !== dotsAt) drawPlaces();
  });

  function paint() {
    if (!ready || !last) return;
    const { legs, colours, both = [], home } = last;
    const by = (k: string) =>
      world
        .shapes()
        .map(s => s.id)
        .filter(id => id && colours(id) === k);
    const key = JSON.stringify([last, world.shapes().map(s => colours(s.id!))]);
    if (key === painted) return;
    painted = key;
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
    drawPlaces();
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
    const s = world.shapes().find(x => x.id === code);
    if (!s) return null;
    const parts: Polygon[] = ringsOf(s).map(coordinates => ({ type: 'Polygon', coordinates }));
    return geoBounds(parts[maxIndex(parts, p => geoArea(p))]);
  }

  function go(quick?: boolean) {
    if (!ready || !root.clientWidth) return;
    framed = size();
    moved = false;
    goal = null;
    map.resize();
    const each: [number, number][][] = (wanted?.points || []).map(p => [[p.lon, p.lat]]);
    for (const c of wanted?.countries || []) {
      const b = mainland(c);
      if (b) each.push(b);
    }
    const together = wanted?.overview ? crowd(each) : null;
    const corners = (together || each).flat();
    const move = { duration: quick || still.matches || document.hidden ? 0 : 1100, maxZoom: wanted?.most || 6 };
    for (const r of world.areas())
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
    // On a phone the whole world is too small to read, so start in the middle of it.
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

  function drawSpot() {
    if (ready) source('spot').setData(collection(spotted?.lat != null ? [pointAt(spotted as Point)] : []));
  }

  return {
    async load() {
      await Promise.all([world.load(), start]);
      source('regions').setData(collection(world.areas()));
      source('countries').setData(
        collection(
          world.shapes().map(s => ({ type: 'Feature', properties: { id: s.id }, geometry: flat(s.geometry) })),
        ),
      );
      ready = true;
      paint();
      go(true);
      drawSpot();
    },
    show(next: Shown) {
      last = next;
      paint();
    },
    /** Shows what the screen is about. */
    frame(next: Target | null, quick?: boolean) {
      wanted = next;
      go(quick);
    },
    /** Goes to something that was picked. */
    focus(next: Target | null, quick?: boolean) {
      wanted = next;
      go(quick);
      moved = true;
    },
    /** New data came: shows it, unless someone is looking at a part of the map they chose. */
    settle(next: Target | null) {
      const same = JSON.stringify(next) === JSON.stringify(wanted);
      wanted = next;
      if (!same && !moved) go();
    },
    zoom(by: number) {
      moved = true;
      const zoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), (goal ?? map.getZoom()) + by));
      map.easeTo({ zoom, duration: still.matches ? 0 : 250 });
      goal = map.isMoving() ? zoom : null;
    },
    full(on: boolean) {
      full = on;
      map.resize();
    },
    /** Whether one finger and the wheel move the map. Not where that would keep the page from scrolling. */
    free(on: boolean) {
      if (on) map.cooperativeGestures.disable();
      else map.cooperativeGestures.enable();
    },
    /** Where the map is, when someone moved it there. */
    view(): View | null {
      const { lng, lat } = map.getCenter();
      return moved ? { center: [lng, lat], zoom: map.getZoom() } : null;
    },
    look(at: View) {
      map.resize();
      framed = size();
      map.jumpTo(at);
      moved = true;
    },
    /** Moves the map up when the card, which starts at `top` in the window, lies on the spot. */
    uncover(p: Point, top: number, right: number) {
      const look = () => {
        if (spotted?.lat !== p.lat || spotted?.lon !== p.lon) return;
        const box = root.getBoundingClientRect();
        const at = map.project([p.lon, p.lat]);
        const by = Math.min(box.top + at.y - (top - 28), at.y - 80);
        if (by > 0 && box.left + at.x < right + 20) {
          moved = true;
          map.panBy([0, by], { duration: still.matches ? 0 : 300 });
        }
      };
      if (map.isMoving()) map.once('moveend', look);
      else look();
    },
    spot(p: Place | null) {
      spotted = p;
      drawSpot();
    },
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
    load: async () => {},
    show(_next: Shown) {},
    frame(_next: Target | null, _quick?: boolean) {},
    focus(_next: Target | null, _quick?: boolean) {},
    zoom(_by: number) {},
    settle(_next: Target | null) {},
    full(_on: boolean) {},
    free(_on: boolean) {},
    view: () => null as View | null,
    look(_at: View) {},
    uncover(_p: Point, _top: number, _right: number) {},
    spot(_p: Place | null) {},
    center: () => null as Point | null,
    raw: undefined as gl.Map | undefined,
  };
}
