// Makes Shared/world.json, the countries the widgets draw, from the website's own map: node ios/scripts/world.mjs
// Each country is a list of outlines; an outline is x, y, x, y... in hundredths of a degree, every point after the
// first as the step from the one before.
import { readFileSync, writeFileSync } from 'node:fs';

const world = JSON.parse(readFileSync(new URL('../../frontend/public/countries.json', import.meta.url)));
const { scale, translate } = world.transform;
const arcs = world.arcs.map(arc => {
  let x = 0, y = 0;
  return arc.map(([a, b]) => { x += a; y += b; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; });
});
const FINE = 0.09;   // degrees: about one point of the largest widget
/** Keeps the points that matter (Douglas and Peucker). Whole arcs, so neighbours still fit together. */
function thin(points) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)], [dx, dy] = [b[0] - a[0], b[1] - a[1]], long = Math.hypot(dx, dy);
  let most = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = [points[i][0] - a[0], points[i][1] - a[1]], off = long ? Math.abs(x * dy - y * dx) / long : Math.hypot(x, y);
    if (off > most) [most, at] = [off, i];
  }
  return most < FINE ? [a, b] : [...thin(points.slice(0, at + 1)).slice(0, -1), ...thin(points.slice(at))];
}
const thinned = arcs.map(thin);
/** Across the 180th meridian the outline goes on instead of jumping to the other side. */
const whole = ring => {
  let shift = 0, last = null;
  return ring.flatMap((i, k) => { const a = i < 0 ? [...thinned[~i]].reverse() : thinned[i]; return k ? a.slice(1) : a; }).map(([x, y]) => {
    if (last !== null && x - last > 180) shift -= 360;
    if (last !== null && x - last < -180) shift += 360;
    last = x;
    return [x + shift, y];
  });
};
const out = {};
for (const g of world.objects.countries.geometries) {
  if (!g.id || g.id === 'AQ') continue;
  const shapes = (g.type === 'Polygon' ? [g.arcs] : g.arcs).map(p => whole(p[0])).map(ring => {
    const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
    return { ring, size: (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) };
  }).sort((a, b) => b.size - a.size);
  out[g.id] = shapes.filter((s, i) => !i || s.size > 0.05).map(({ ring }) => {
    let x = 0, y = 0;
    return ring.flatMap(([a, b]) => { const [p, q] = [Math.round(a * 100), Math.round(b * 100)], step = [p - x, q - y]; [x, y] = [p, q]; return step; });
  });
}
writeFileSync(new URL('../Shared/world.json', import.meta.url), JSON.stringify(out));
