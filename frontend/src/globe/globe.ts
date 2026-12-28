/* The globe: countries that can be pressed, drawn on a canvas without any map service.
   Fetched only where it is shown. */
import { geoArea, geoCentroid, geoContains, geoDistance, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import dataUrl from './globe.json?url';

type Spot = [lon: number, lat: number];
type Land = Feature<Polygon | MultiPolygon> & { id: string };
/** A line between two countries. `at` is when it starts to draw itself; without it, it is there at once. */
export interface Route {
  from: string;
  to: string;
  at?: number;
}
export interface GlobeOptions {
  been?: string[];
  want?: string[];
  routes?: Route[];
  /** Degrees a millisecond. */
  spin?: number;
  rotate?: [number, number];
  /** In pixels, from the size of the canvas. */
  radius?: (w: number, h: number) => number;
  center?: (w: number, h: number) => [number, number];
  /** Without it the globe only turns. */
  press?: (id: string) => void;
  hover?: (id: string | null, e?: PointerEvent) => void;
}
export interface Globe {
  set(been: string[], want?: string[]): void;
  routes(list: Route[]): void;
  /** Brings a country to the front. */
  turn(id: string): void;
  has(id: string): boolean;
  destroy(): void;
}

const LONG_AGO = -1e9;
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const mix = (a: string, b: string, t: number) => {
  const n = (s: string) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const to = n(b);
  return `rgb(${n(a)
    .map((v, i) => Math.round(v + (to[i] - v) * t))
    .join()})`;
};
const ease = (t: number) => 1 - (1 - t) ** 4;

async function read() {
  const r = await fetch(dataUrl);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const { world, small } = (await r.json()) as { world: Topology; small: [string, number, number][] };
  const countries = world.objects.countries as GeometryCollection;
  const lands = feature(world, countries).features.filter(f => f.geometry) as Land[];
  /* The middle of the biggest piece, so France is not pulled towards Guiana. */
  const middle = new Map<string, Spot>(
    lands.map(f => {
      if (f.geometry.type === 'Polygon') return [f.id, geoCentroid(f)];
      const parts = f.geometry.coordinates.map((c): Polygon => ({ type: 'Polygon', coordinates: c }));
      return [f.id, geoCentroid(parts.reduce((a, b) => (geoArea(a) > geoArea(b) ? a : b)))];
    }),
  );
  const dots = new Map<string, Spot>(small.map(([id, lon, lat]) => [id, [lon, lat]]));
  for (const [id, p] of dots) middle.set(id, p);
  /* Each island by itself, its size and how far it reaches from its middle, to tell what is on the edge of the globe. */
  const pieces = lands.flatMap(f =>
    (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(coordinates => {
      const shape: Polygon = { type: 'Polygon', coordinates };
      const center = geoCentroid(shape);
      const reach = Math.max(...coordinates[0].map(q => geoDistance(q as Spot, center)));
      return { id: f.id, shape, size: geoArea(shape), center, reach };
    }),
  );
  return { lands, pieces, borders: mesh(world, countries, (a, b) => a !== b), dots, middle };
}
let reading: ReturnType<typeof read> | null = null;

export async function createGlobe(canvas: HTMLCanvasElement, o: GlobeOptions): Promise<Globe> {
  const { lands, pieces, borders, dots, middle } = await (reading ??= read().catch(e => {
    reading = null;
    throw e;
  }));
  const C = {
    ...{ bg: css('--bg'), sea: css('--raise'), land: css('--dim'), rim: css('--calm'), ink: css('--ink') },
    ...{ been: css('--been'), beenHot: css('--blue'), want: css('--want'), wantHot: css('--wish'), hot: css('--calm') },
  };
  const x = canvas.getContext('2d')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const been = new Map((o.been || []).map(id => [id, LONG_AGO]));
  const want = new Set(o.want);
  let routes = o.routes || [];
  let hot: string | null = null;
  let w = 0;
  let h = 0;
  let frame = 0;
  let last = 0;
  let seen = true;
  let speed = 0;
  let goal: Spot | null = null;
  let restUntil = 0;
  let drag: { x: number; y: number; from: [number, number]; t: number; far: number; lastX: number } | null = null;

  const p = geoOrthographic()
    .rotate(o.rotate || [-12, -38])
    .clipAngle(90)
    .precision(0.5);
  const path = geoPath(p, x);
  const wake = () => {
    frame ||= requestAnimationFrame(draw);
  };
  function size() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    const sharp = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * sharp;
    canvas.height = h * sharp;
    x.setTransform(sharp, 0, 0, sharp, 0, 0);
    p.scale(o.radius ? o.radius(w, h) : Math.min(w, h) / 2 - 2).translate(o.center ? o.center(w, h) : [w / 2, h / 2]);
    // At once: a resized canvas is empty until it is drawn again.
    cancelAnimationFrame(frame);
    draw(performance.now());
  }
  const front = (q: Spot) => {
    const [l, f] = p.rotate();
    return geoDistance(q, [-l, -f]) < 1.53;
  };
  function dot(q: Spot) {
    if (!front(q)) return;
    const [cx, cy] = p(q)!;
    x.beginPath();
    x.arc(cx, cy, Math.max(3.2, p.scale() / 85), 0, 7);
    x.fillStyle = C.ink;
    x.strokeStyle = C.bg;
    x.lineWidth = 2;
    x.fill();
    x.stroke();
  }
  /** A line that rises over the globe. True while it is still drawing itself. */
  function line(r: Route, now: number) {
    const from = middle.get(r.from);
    const to = middle.get(r.to);
    if (!from || !to) return false;
    const t = calm.matches || r.at == null ? 1 : Math.max(0, Math.min(1, (now - r.at) / 1100));
    const on = geoInterpolate(from, to);
    const lift = Math.min(0.22, geoDistance(from, to) * 0.22);
    const [cx, cy] = p.translate();
    x.beginPath();
    let pen = false;
    for (let i = 0; i <= 60 * ease(t); i++) {
      const q = on(i / 60);
      const s = front(q) && p(q);
      if (s) {
        const up = 1 + lift * Math.sin((Math.PI * i) / 60);
        x[pen ? 'lineTo' : 'moveTo'](cx + (s[0] - cx) * up, cy + (s[1] - cy) * up);
      }
      pen = !!s;
    }
    x.strokeStyle = C.ink;
    x.lineWidth = Math.max(1.6, p.scale() / 210);
    x.lineCap = 'round';
    x.stroke();
    dot(from);
    if (t > 0.9) dot(to);
    return t < 1;
  }
  /** Point by point, with what is behind the globe pushed out to its edge. */
  function plainly(shape: Polygon) {
    const [l, f] = p.rotate().map(v => (v * Math.PI) / 180);
    const [cx, cy] = p.translate();
    for (const ring of shape.coordinates) {
      ring.forEach(([lon, lat], i) => {
        const a = (lon * Math.PI) / 180 + l;
        const b = (lat * Math.PI) / 180;
        const across = Math.cos(b) * Math.sin(a);
        const up = Math.sin(b) * Math.cos(f) + Math.cos(b) * Math.cos(a) * Math.sin(f);
        const near = Math.cos(b) * Math.cos(a) * Math.cos(f) - Math.sin(b) * Math.sin(f);
        const k = p.scale() / (near < 0 ? Math.hypot(across, up) : 1);
        x[i ? 'lineTo' : 'moveTo'](cx + across * k, cy - up * k);
      });
      x.closePath();
    }
  }
  /** Turns it a little. True while it is moving. */
  function move(now: number, dt: number) {
    const [a, b] = p.rotate();
    if (goal) {
      const k = calm.matches ? 1 : 1 - Math.exp(-dt / 220);
      const d = ((goal[0] - a + 540) % 360) - 180;
      p.rotate([a + d * k, b + (goal[1] - b) * k]);
      if (Math.abs(d) + Math.abs(goal[1] - b) < 0.1) goal = null;
      return true;
    }
    if (drag || calm.matches) return false;
    if (Math.abs(speed) > 0.002) {
      p.rotate([a + speed * dt, b]);
      speed *= Math.exp(-dt / 400);
      return true;
    }
    if (!o.spin || hot) return false;
    if (now > restUntil) p.rotate([a + dt * o.spin, b]);
    return true;
  }
  function draw(now: number) {
    frame = 0;
    if (!w || !h) return;
    let more = move(now, Math.min(50, Math.max(0, now - last)));
    last = now;
    x.clearRect(0, 0, w, h);
    x.beginPath();
    path({ type: 'Sphere' });
    x.fillStyle = C.sea;
    x.fill();
    const colour = (id: string) => {
      if (been.has(id)) {
        const t = calm.matches ? 1 : Math.min(1, (now - been.get(id)!) / 450);
        more ||= t < 1;
        return hot === id ? C.beenHot : mix(C.land, C.been, ease(t));
      }
      if (want.has(id)) return hot === id ? C.wantHot : C.want;
      return hot === id ? C.hot : C.land;
    };
    const [l, f] = p.rotate();
    const paint = new Map<string, Polygon[]>();
    const odd = new Set<Polygon>();
    for (const one of pieces) {
      const away = geoDistance(one.center, [-l, -f]);
      if (away - one.reach > Math.PI / 2) continue;
      // Cut by the edge, a shape is at rare angles taken for the whole globe. That one is drawn without the library.
      if (away + one.reach > Math.PI / 2 && path.area(one.shape) > (one.size * 1.05 + 0.003) * p.scale() ** 2)
        odd.add(one.shape);
      const c = colour(one.id);
      if (!paint.has(c)) paint.set(c, []);
      paint.get(c)!.push(one.shape);
    }
    for (const [c, list] of paint) {
      x.beginPath();
      for (const shape of list) {
        if (odd.has(shape)) plainly(shape);
        else path(shape);
      }
      x.fillStyle = c;
      x.fill();
    }
    x.beginPath();
    path(borders);
    x.strokeStyle = C.sea;
    x.lineWidth = Math.max(0.7, p.scale() / 480);
    x.stroke();
    for (const [id, q] of dots) {
      if ((!been.has(id) && !want.has(id) && hot !== id) || !front(q)) continue;
      const [cx, cy] = p(q)!;
      x.beginPath();
      x.arc(cx, cy, Math.max(4, p.scale() / 75), 0, 7);
      x.fillStyle = hot === id ? C.beenHot : been.has(id) ? C.been : C.want;
      x.fill();
    }
    x.beginPath();
    path({ type: 'Sphere' });
    x.strokeStyle = C.rim;
    x.lineWidth = 0.7;
    x.stroke();
    for (const r of routes) if (line(r, now)) more = true;
    if (more && seen) wake();
  }

  function at(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    const q: [number, number] = [e.clientX - box.left, e.clientY - box.top];
    const near = (s: [number, number] | null) => (s ? Math.hypot(s[0] - q[0], s[1] - q[1]) : Infinity);
    if (near(p.translate()) > p.scale()) return null;
    const reach = e.pointerType === 'mouse' ? 9 : 16;
    for (const [id, c] of dots) if (front(c) && near(p(c)) < reach) return id;
    const spot = p.invert!(q);
    return (spot && lands.find(f => geoContains(f, spot))?.id) || null;
  }
  const point = (id: string | null, e?: PointerEvent) => {
    if (id !== hot) wake();
    hot = id;
    o.hover?.(id, e);
  };
  const off = new AbortController();
  if (o.press) {
    const { signal } = off;
    canvas.style.touchAction = 'pan-y'; // up and down still scrolls the page
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button) return;
      drag = {
        x: e.clientX,
        y: e.clientY,
        from: p.rotate().slice(0, 2) as Spot,
        t: e.timeStamp,
        far: 0,
        lastX: e.clientX,
      };
      speed = 0;
      goal = null;
    };
    const moved = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      if (!drag) {
        if (e.pointerType !== 'mouse') return;
        const id = at(e);
        point(id, e);
        canvas.style.cursor = id ? 'pointer' : near(e) ? 'grab' : '';
        return;
      }
      const degrees = 57.3 / p.scale();
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.far = Math.max(drag.far, Math.hypot(dx, dy));
      if (drag.far <= 5) return;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
      if (hot) point(null);
      speed = 0.7 * speed + (0.3 * (e.clientX - drag.lastX) * degrees) / Math.max(1, e.timeStamp - drag.t);
      drag.lastX = e.clientX;
      drag.t = e.timeStamp;
      p.rotate([drag.from[0] + dx * degrees, Math.max(-75, Math.min(75, drag.from[1] - dy * degrees))]);
      wake();
    };
    const near = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const [cx, cy] = p.translate();
      return Math.hypot(e.clientX - box.left - cx, e.clientY - box.top - cy) < p.scale();
    };
    const up = (e: PointerEvent) => {
      if (!drag || !e.isPrimary) return;
      const { far } = drag;
      drag = null;
      restUntil = performance.now() + 6000;
      canvas.style.cursor = '';
      const id = far <= 5 && e.type === 'pointerup' ? at(e) : null;
      if (id) o.press!(id);
      wake();
    };
    canvas.addEventListener('pointerdown', down, { signal });
    canvas.addEventListener('pointermove', moved, { signal });
    canvas.addEventListener('pointerup', up, { signal });
    canvas.addEventListener('pointercancel', up, { signal });
    canvas.addEventListener('pointerleave', () => point(null), { signal });
  }
  calm.addEventListener('change', wake, { signal: off.signal });
  const resized = new ResizeObserver(size);
  resized.observe(canvas);
  const visible = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen) wake();
  });
  visible.observe(canvas);

  return {
    set(ids, wanted) {
      const now = performance.now();
      for (const id of [...been.keys()]) if (!ids.includes(id)) been.delete(id);
      for (const id of ids) if (!been.has(id)) been.set(id, now);
      if (wanted) {
        want.clear();
        for (const id of wanted) want.add(id);
      }
      wake();
    },
    routes(list) {
      routes = list;
      wake();
    },
    turn(id) {
      const c = middle.get(id);
      if (!c) return;
      goal = [-c[0], Math.max(-60, Math.min(60, -c[1] * 0.8))];
      speed = 0;
      restUntil = performance.now() + 6000;
      wake();
    },
    has: id => middle.has(id),
    destroy() {
      off.abort();
      resized.disconnect();
      visible.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
