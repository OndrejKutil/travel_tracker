// Makes src/globe/globe.json, the light countries of the globe, from public/countries.json:
// npm i --no-save topojson-simplify@3 && node scripts/globe.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { geoArea, geoCentroid } from 'd3-geo';
import { feature, quantize } from 'topojson-client';
import { filter, filterWeight, presimplify, quantile, simplify } from 'topojson-simplify';

const world = JSON.parse(readFileSync(new URL('../public/countries.json', import.meta.url)));
const countries = world.objects.countries;
countries.geometries = countries.geometries.filter(g => g.id && g.id !== 'AQ');
// Too small to press or to see: drawn as a dot.
const small = countries.geometries
  .map(g => feature(world, g))
  .filter(f => geoArea(f) < 0.00012)
  .map(f => [f.id, ...geoCentroid(f).map(v => +v.toFixed(1))]);
let t = presimplify(world);
t = simplify(t, quantile(t, 0.965));
t = quantize(filter(t, filterWeight(t, 0.12)), 4000);
for (const g of t.objects.countries.geometries) delete g.properties;
writeFileSync(new URL('../src/globe/globe.json', import.meta.url), JSON.stringify({ world: t, small }));
