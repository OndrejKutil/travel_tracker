// The first page and the lists: what comes next, the map beside it, and that the map does what it says.
import assert from 'node:assert/strict';
import { launch, outside, signIn } from './_browser.mjs';

const B = process.env.BASE, API = process.env.API, b = await launch(), bad = [], ok = m => console.log('ok ', m);
const open = async o => {
  const p = await (await b.newContext(o)).newPage();
  p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
  p.on('pageerror', e => bad.push(e.stack));
  p.on('console', m => m.type() === 'error' && !outside(m) && bad.push(m.text()));
  await p.goto(`${B}/signin`);
  await signIn(p);
  await p.waitForFunction(() => window.travel.map?.getZoom());
  await rest(p);
  return p;
};
const rest = async p => {
  await p.waitForTimeout(400);
  await p.waitForFunction(() => !travel.map.isMoving());
  await p.waitForTimeout(300);
};
const go = async (p, to) => { await p.evaluate(x => { travel.go(x); }, to); await rest(p); };
const at = (p, lon, lat) => p.evaluate(([lon, lat]) => {
  const q = travel.map.project([lon, lat]), r = document.getElementById('map').getBoundingClientRect();
  return [q.x + r.left, q.y + r.top];
}, [lon, lat]);
const press = async (p, lon, lat) => { const [x, y] = await at(p, lon, lat); await p.mouse.move(x - 3, y); await p.mouse.move(x, y); await p.waitForTimeout(120); const name = await p.textContent('#tip'); await p.mouse.click(x, y); await p.waitForTimeout(400); return name; };
const zoom = p => p.evaluate(() => travel.map.getZoom());
const path = p => new URL(p.url()).pathname;
const box = (p, s) => p.locator(s).first().boundingBox();
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
const call = async (p, name, data) => (await p.request.post(`${API}/rest/v1/rpc/${name}`, { data, headers: { Authorization: 'Bearer test' } })).json();

const p = await open({ viewport: { width: 1536, height: 730 } });
{
  const map = await box(p, '#stage'), next = await box(p, '.next'), head = await box(p, '#head');
  assert.equal(map.y, head.height); assert.equal(Math.round(map.y + map.height), 730); assert(map.x + map.width > 1500, 'the map reaches the edge');
  for (const s of ['h1', '.next', '#body .rows']) { const r = await box(p, s); assert(r.x + r.width <= map.x, `${s} is beside the map`); }
  assert(next.y + next.height < 730, 'the next trip is in sight at once');
  const inside = await p.evaluate(() => [['Lisbon', -9.14, 38.72], ['Athens', 23.73, 37.98], ['Vienna', 16.37, 48.21]].every(([, lon, lat]) => { const q = travel.map.project([lon, lat]), m = document.getElementById('map'); return q.x > 72 && q.y > 60 && q.x < m.clientWidth && q.y < m.clientHeight; }));
  assert(inside); assert(await zoom(p) > 2.2, 'closer than the whole world');
  ok('the map fills the window beside the column and starts where most places are');
}
{
  await p.waitForFunction(() => travel.map.loaded() && travel.map.areTilesLoaded()); await p.waitForTimeout(1500);   // its pictures come from the internet
  const frames = await p.evaluate(() => new Promise(r => { let n = 0; travel.map.on('render', () => n++); setTimeout(() => r(n), 1500); }));
  assert.equal(frames, 0); ok('a map nobody touches is not drawn again');
}
{ // the next trip
  await call(p, 'travel_add_trip', { p: { name: 'Bratislava', start: day(1), end: day(2), stops: [{ country: 'SK', city: 'Bratislava', lat: 48.15, lon: 17.11 }] } });
  await p.reload(); await p.waitForSelector('.next >> text=Tomorrow'); assert.equal(await p.textContent('.next h2'), 'Bratislava');
  const id = (await call(p, 'travel_add_trip', { p: { name: 'Budapest', start: day(-2), end: day(3), stops: [{ country: 'HU', city: 'Budapest', lat: 47.5, lon: 19.04 }] } })).id;
  await p.reload(); await p.waitForSelector('.next >> text=Day 3 of 6');
  assert.equal(await p.locator('#body .rows >> text=Budapest').count(), 0, 'not twice');
  await p.click('.next'); await p.waitForSelector('h1:text-is("Budapest")'); if (id) assert.equal(path(p), `/trip/${id}`);
  ok('the next trip counts the days, and then says which day it is');
  await go(p, '/trips');
  assert.equal(await p.textContent('.year h2 >> nth=0'), 'Planned');
  assert.deepEqual(await p.$$eval('.year:first-child .what a', l => l.map(a => a.textContent)), ['Bratislava', 'Naples and Amalfi'], 'the soonest first');
  const years = (await p.$$eval('.year h2', l => l.map(h => h.textContent))).slice(1);
  assert.deepEqual(years, [...years].sort((x, y) => +(y === 'No date' ? 0 : y) - +(x === 'No date' ? 0 : x))); ok('trips by year, the planned ones first');
}
await p.close();

const q = await open({ viewport: { width: 1536, height: 730 } });
{ // pressing
  assert.match(await press(q, 19.5, 52.5), /^Poland/); await q.waitForSelector('#card >> text=No trips there yet');
  assert(await q.isHidden('#tip'));
  await q.click('#card >> text="Add to a trip"'); await q.click('.menu:popover-open >> text="New trip"'); await q.waitForSelector('.stop-head >> text=Poland');
  await q.click('text="Cancel"'); await q.click('text=Discard changes'); await rest(q);
  if (path(q) !== '/') await go(q, '/');
  ok('a country without trips can be pressed and added');
  assert.equal(await press(q, 16.37, 48.21), 'Vienna, 3 trips'); await q.waitForSelector('#card >> text=Interrail');
  await q.click('#card >> text="Close"'); assert.equal(await q.evaluate(() => document.activeElement.tagName), 'CANVAS');
  await press(q, 16.37, 48.21); await q.click('#card >> text=Vienna for a concert'); await q.waitForSelector('h1:text-is("Vienna for a concert")');
  await go(q, '/'); assert.match(await press(q, 23.73, 37.98), /^Athens/); await q.waitForSelector('h1:text-is("Family holiday in Greece")');
  ok('of pins on each other the nearest is pressed, and one with several trips lists them');
}
{ // the view
  await go(q, '/'); await q.click('[data-zoom=home]'); await rest(q); const z = await zoom(q);
  await q.click('[data-zoom=in]'); await q.waitForTimeout(60); await q.click('[data-zoom=in]'); await rest(q);
  assert(Math.abs(await zoom(q) - z - 2) < 0.05, 'two presses are two steps');
  await q.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await q.waitForTimeout(600); await rest(q);
  assert(Math.abs(await zoom(q) - z - 2) < 0.05, 'coming back to the tab leaves the map alone');
  await go(q, '/trip/9'); await q.goBack(); await rest(q); assert.equal(path(q), '/'); assert(Math.abs(await zoom(q) - z - 2) < 0.05, 'and so does a trip and back');
  const [x, y] = await at(q, 10, 48); await q.mouse.move(Math.max(600, Math.min(x, 1400)), Math.max(200, Math.min(y, 600))); const before = await zoom(q); await q.mouse.wheel(0, -300); await q.waitForTimeout(700); assert(await zoom(q) > before, 'the wheel zooms');
  await q.click('[data-zoom=home]'); await rest(q); assert(Math.abs(await zoom(q) - z) < 0.05);
  await q.setViewportSize({ width: 1010, height: 520 }); await q.waitForTimeout(600); await rest(q); assert(await zoom(q) < z - 0.1, 'a smaller window frames it again');
  await q.setViewportSize({ width: 1536, height: 730 }); await q.waitForTimeout(600); await rest(q); assert(Math.abs(await zoom(q) - z) < 0.05);
  ok('the view stays where it was put, and is framed again only when nobody moved it');
}
{ // full screen
  const full = () => q.evaluate(() => document.body.classList.contains('full'));
  await go(q, '/trips'); await go(q, '/');
  await q.click('#expand'); assert(await full()); await q.goBack(); await q.waitForTimeout(300); assert(!(await full())); assert.equal(path(q), '/');
  await q.click('#expand'); await q.keyboard.press('Escape'); await q.waitForTimeout(300); assert(!(await full())); await q.goBack(); await q.waitForSelector('h1:text-is("Trips")');
  await go(q, '/new'); await q.fill('#name', 'Kept'); await q.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent === 'Find it on the map instead').click());
  await q.goBack(); await q.waitForTimeout(300); assert(!(await full())); assert.equal(path(q), '/new'); assert.equal(await q.inputValue('#name'), 'Kept');
  await q.click('#expand'); await q.click('#expand'); await q.waitForTimeout(300); assert.equal(await q.inputValue('#name'), 'Kept');
  await q.click('text="Cancel"'); await q.click('text=Discard changes');
  ok('Back and Escape close the full map, and nothing typed is lost');
}
await q.close();

{ // a phone
  const m = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const map = await box(m, '#stage'), h1 = await box(m, 'h1');
  assert.equal(map.y, 60); assert(map.height > 440); assert(h1.y > map.y + map.height && h1.y + h1.height < 844, 'the heading is under the map, in sight');
  await m.fill('#find', 'Athens'); await m.waitForSelector('#find-results >> text=Greece'); await m.keyboard.press('Enter'); await m.waitForSelector('#card >> text=Family holiday in Greece'); await rest(m); await rest(m);
  const [, y] = await at(m, 23.73, 37.98); assert(y < (await box(m, '#card')).y - 8, 'the card does not lie on its place');
  await m.click('#card >> text="Close"'); await m.click('[data-zoom=home]'); await rest(m);
  const [sx, sy] = await at(m, 40, 58); await m.touchscreen.tap(Math.min(sx, 380), sy); await m.waitForSelector('#card >> text=Russia'); await m.waitForTimeout(500); assert(await m.isHidden('#tip'), 'no name is left on the screen after a tap');
  for (const x of ['/', '/trips', '/places', '/places/peak', '/ideas', '/country/SI', '/claude']) for (const width of [390, 320]) {
    await m.setViewportSize({ width, height: 700 }); await go(m, x);
    assert(!(await m.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${x} is too wide at ${width}`);
  }
  ok('on a phone the map comes first and nothing is cut off');
}
assert.deepEqual(bad, []);
await b.close();
console.log('ALL PASSED');
