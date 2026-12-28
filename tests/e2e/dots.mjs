// Dots that would touch are one dot; pressing it or zooming in takes them apart.
import assert from 'node:assert/strict';
import { launch, signIn } from './_browser.mjs';

const B = process.env.BASE, b = await launch();
const ok = t => console.log('ok', t);
const p = await (await b.newContext({ viewport: { width: 1360, height: 850 }, reducedMotion: 'reduce' })).newPage();
p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
const add = (name, idea, stops) =>
  p.request.post(`${process.env.API}/rest/v1/rpc/travel_add_trip`, { headers: { Authorization: 'Bearer test' }, data: { p: { name, idea, start: idea ? null : '2025-05-01', end: idea ? null : '2025-05-04', stops } } });
const at = (city, kind, lat, lon) => ({ country: 'LT', city, kind, lat, lon });

await p.goto(`${B}/signin`); await signIn(p);
const r = await add('Baltic days', false, [at('Old tower', 'sight', 54.6868, 25.2907), at('Vilnius', 'city', 54.6872, 25.2797), at('Hill of crosses', 'sight', 54.6866, 25.2976), at('Lake castle', 'sight', 54.6522, 24.9336)]);
assert(r.ok(), await r.text());
await add('Baltic idea', true, [at('Paper museum', 'sight', 54.69, 25.27)]);
await p.reload(); await p.waitForFunction(() => window.travel.map?.getZoom() && travel.trips?.some(t => t.name === 'Baltic days'));

const dots = () => p.evaluate(() => travel.map.getSource('mine').serialize().data.features.map(f => ({ ...f.properties, ...travel.map.project(f.geometry.coordinates) })));
const look = async (lon, lat, zoom) => { await p.evaluate(([c, zoom]) => travel.map.jumpTo({ center: c, zoom }), [[lon, lat], zoom]); await p.waitForTimeout(300); };
const names = l => l.map(d => d.name).filter(n => /tower|Vilnius|crosses|castle|Paper/.test(n)).sort();

await look(25.28, 54.68, 4);
let all = await dots(); const total = all.reduce((n, d) => n + 1 + d.more, 0);
assert.deepEqual(names(all), ['Paper museum', 'Vilnius'], 'the city names the dot, an idea stays apart');
assert.equal(all.find(d => d.name === 'Vilnius').more, 3);
assert(all.some(d => d.name === 'Lisbon') && !all.some(d => d.name === 'Cascais'), 'as many visits: the first of the trip names the dot');
for (const z of [2, 4, 6, 8, 11, 15]) {
  await look(25.28, 54.68, z); all = await dots();
  assert.equal(all.reduce((n, d) => n + 1 + d.more, 0), total, `every place is in one dot at ${z}`);
  for (const d of all) for (const e of all) if (d !== e && !d.plan === !e.plan) assert(Math.hypot(d.x - e.x, d.y - e.y) >= 17.9, `${d.name} touches ${e.name} at ${z}`);
}
assert.deepEqual(names(all), ['Hill of crosses', 'Lake castle', 'Old tower', 'Paper museum', 'Vilnius']); assert(all.every(d => !/more/.test(d.icon) || d.more)); ok('dots that touch are one, named after the city, and come apart');

await look(25.28, 54.68, 8);
const box = await p.locator('#map').boundingBox(), v = (await dots()).find(d => d.name === 'Vilnius');
await p.mouse.move(box.x + v.x + 3, box.y + v.y); await p.waitForFunction(() => !document.getElementById('tip').hidden);
assert.equal(await p.textContent('#tip'), 'Vilnius and 2 more places');
await p.mouse.click(box.x + v.x + 3, box.y + v.y); await p.waitForFunction(() => travel.map.getZoom() > 8.5);
assert(names(await dots()).length > 3); assert.equal(new URL(p.url()).pathname, '/'); ok('pointing says how many, pressing takes them apart');

await p.evaluate(() => travel.go(`/trip/${travel.trips.find(t => t.name === 'Baltic days').id}`)); await p.waitForSelector('h1:text-is("Baltic days")');
await look(25.28, 54.68, 4); all = (await dots()).filter(d => d.state === 'on');
assert.equal(all.length, 4); assert(all.every(d => !d.more)); ok('an open trip keeps all its places apart');
await b.close();
