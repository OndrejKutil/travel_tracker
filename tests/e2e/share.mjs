// Sharing a trip: the panel, the page anyone with the link gets, and that it stays live without jumping.
import assert from 'node:assert/strict';
import { launch, outside, signIn } from './_browser.mjs';

const B = process.env.BASE, API = process.env.API, b = await launch(), bad = [], ok = m => console.log('ok ', m);
const SIZES = { d: { viewport: { width: 1536, height: 730 } }, m: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, s: { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true } };
const page = async (o = {}) => {
  const p = await (await b.newContext({ ...SIZES.d, ...o })).newPage();
  p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
  p.on('pageerror', e => bad.push(e.stack));
  p.on('console', m => m.type() === 'error' && !outside(m) && !/ERR_FAILED|status of 400/.test(m.text()) && bad.push(m.text()));
  return p;
};
const call = async (f, data = {}, as = 'Bearer test') => (await fetch(`${API}/rest/v1/rpc/${f}`, { method: 'POST', body: JSON.stringify(data), headers: as ? { Authorization: as } : {} })).json();
const save = (type, p, trip = 130) => call('travel_plan_save', { p_trip: trip, p_type: type, p });
const fits = async (p, name) => assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${name} is wider than the screen`);
const go = async (p, h) => { await p.evaluate(x => { travel.go(x); }, h); await p.waitForTimeout(300); };
// The tab goes to the background and comes back, as the page sees it.
const look = (p, on) => p.evaluate(on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
const robots = p => p.evaluate(() => document.querySelector('meta[name=robots]')?.content ?? null);

// Things that must never show, next to one that does.
await call('travel_update_trip', { p_id: 130, p: { notes: 'Secret trip note', people: ['Secret Person'], cost: 98765 } });
await save('stay', { id: 1, notes: 'Secret door code', link: 'https://example.com/secret' });
await save('transport', { id: 1, notes: 'Secret ride note', terminal: 'Secret gate', seat: 'Secret seat' });
await call('travel_diary_save', { p_trip: 130, p_day: '2027-04-18', p_text: 'Secret diary' });
await call('travel_list_save', { p_id: null, p: { trip: 130, list: 'todo', title: 'Secret task' } });
const HIDDEN = /secret|98765|98,765|SAMPLE|1,?450|1,?650|CZK|Hand luggage|Buy tickets ahead|Capri by boat|Hostel in Sorrento|Praiano/i;

const p = await page({ permissions: ['clipboard-read', 'clipboard-write'] });
await p.goto(`${B}/signin`); await signIn(p);
await go(p, '/trip/20'); await p.waitForSelector('h1'); assert.equal(await p.locator('.sharing').count(), 0, 'an idea is not shared');
await go(p, '/trip/130/day/2027-04-18');
await p.click('.sharing .pill:text-is("Share")'); await p.waitForSelector('.share-panel:popover-open h2:text-is("Share this trip")');
await p.screenshot({ path: 'shots/share-panel-off-d.png' });
await call('test_fail', { on: true }); await p.click('button:text-is("Turn on the link")'); await p.waitForSelector('.share-panel [role=alert]:has-text("Not turned on")'); await call('test_fail', { on: false });
await p.click('button:text-is("Turn on the link")'); await p.waitForSelector('.share-panel h2:text-is("The link is on")');
await p.click('button:text-is("Copy the link")'); await p.waitForSelector('button:text-is("Copied")');
const url = await p.evaluate(() => navigator.clipboard.readText()), token = url.split('/').at(-1);
assert.match(url, new RegExp(`^${B}/shared/[0-9a-f]{64}$`)); assert.equal((await call('travel_shares'))[130], token);
assert.equal(await p.getAttribute('.share-panel a', 'href'), url); assert(await p.isVisible('.sharing .pill:text-is("Shared")'));
await p.screenshot({ path: 'shots/share-panel-on-d.png' });
await p.keyboard.press('Escape'); assert.equal(await p.locator('.share-panel:popover-open').count(), 0);
assert(!(await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes(token)); assert.equal(await robots(p), null); ok('the owner turns the link on and copies it, and hears when that fails');

// ---- a visitor
const v = await page({ ...SIZES.m, reducedMotion: 'reduce' }), asked = [], sent = [];
v.on('request', r => { sent.push(r); if (/rpc\/travel_shared/.test(r.url())) asked.push(r); });
await v.goto(url); await v.waitForSelector('h1:text-is("Naples and Amalfi")');
const text = await v.innerText('#root');
for (const seen of ['17 to 22 Apr 2027, 6 days', 'Prague Airport to Naples Airport', 'Flight XX 123, arrives 08:50', '06:55', 'Saturday 17 April', 'Sansevero Chapel', '12:30', 'Room near Via Toledo', 'Guesthouse in Positano', 'Thursday 22 April']) assert(text.includes(seen), seen);
const answer = await (await asked[0].response()).text(), html = await v.content();
for (const [where, all] of [['the page', html], ['the answer', answer]]) assert(!HIDDEN.test(all), `${where} shows ${HIDDEN.exec(all)?.[0]}`);
assert.equal(asked[0].headers().authorization, undefined);
assert.equal(await robots(v), 'noindex, nofollow'); assert.equal(await v.title(), 'Naples and Amalfi');
await v.waitForFunction(() => window.travel.map?.getZoom() > 7); await v.waitForTimeout(1500);
for (const r of sent) { const own = r.url().startsWith(B) || r.url().startsWith(API); assert(own || !(r.url() + JSON.stringify(r.headers()) + (r.postData() ?? '')).includes(token), `the token went to ${r.url()}`); assert(!/photon|\/api\//.test(r.url()), r.url()); }
assert(!(await v.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }) + document.cookie)).includes(token));
assert(!(await v.isVisible('#head nav')) && !(await v.isVisible('#search')) && !(await v.isVisible('.sharing')));
const order = await v.$$eval('[id="day-2027-04-20"] .words b', x => x.map(y => y.textContent)); assert.deepEqual(order, ['Naples to Sorrento', 'Sorrento to Positano', 'Guesthouse in Positano']);
ok('a visitor sees the days, and none of what is private is in the page or the answer; the link goes nowhere else');

for (const [n, o] of Object.entries(SIZES)) {
  await v.setViewportSize(o.viewport); await v.evaluate(() => scrollTo(0, 0)); await v.waitForTimeout(400); await v.click('[data-zoom=home]', { force: true }).catch(() => {}); await v.waitForTimeout(900); await fits(v, `shared-${n}`);
  await v.screenshot({ path: `shots/shared-${n}.png` });
  const small = await v.$$eval('#main button, #main a, #head a', x => x.filter(e => e.offsetParent && !e.closest('.maplibregl-map') && (e.offsetHeight < 44 || e.offsetWidth < 44)).map(e => e.outerHTML.slice(0, 80))); assert.deepEqual(small, [], n);
}
await v.setViewportSize(SIZES.m.viewport); await v.evaluate(() => scrollTo(0, 0));
const zoom = await v.evaluate(() => travel.map.getZoom());
await v.click('.head:has-text("Path of the Gods")'); await v.waitForTimeout(400); assert(await v.evaluate(z => travel.map.getZoom() > z, zoom)); ok('fits every screen, and a press shows the place on the map');

// ---- live
await v.locator('.head:has-text("Path of the Gods")').scrollIntoViewIfNeeded(); await v.evaluate(() => { scrollBy(0, 200); document.querySelector('h1').kept = true; }); await v.waitForTimeout(200);
const top = () => v.evaluate(() => document.querySelector('[id*="Path of the Gods"]').getBoundingClientRect().top), before = await top(), at = await v.evaluate(() => JSON.stringify(travel.map.getCenter()));
for (const [i, title] of ['Morning market', 'Botanical garden'].entries()) await save('item', { title, day: '2027-04-18', at: `0${8 + i}:15`, lat: 40.85, lon: 14.26, kind: 'sight' });
let n = asked.length; await look(v, false); await look(v, true); await v.waitForSelector('text=Morning market'); assert(asked.length === n + 1);
assert(Math.abs((await top()) - before) <= 1, `what is read moved from ${before} to ${await top()}`); assert(await v.evaluate(() => document.querySelector('h1').kept)); assert.equal(await v.evaluate(() => JSON.stringify(travel.map.getCenter())), at); ok('coming back to the tab brings changes, without moving the page or the map');

{ // by the clock: about once a minute, never while hidden
  const c = await page(); await c.clock.install(); let times = 0; c.on('request', r => { if (/rpc\/travel_shared/.test(r.url()) && r.method() === 'POST') times++; });
  await c.goto(url); await c.waitForSelector('h1:text-is("Naples and Amalfi")'); assert.equal(times, 1); await c.clock.runFor(50000); assert.equal(times, 1);
  await call('travel_update_trip', { p_id: 130, p: { name: 'Naples in spring' } }); await c.clock.runFor(12000); await c.waitForSelector('h1:text-is("Naples in spring")'); assert.equal(times, 2);
  await look(c, false); await c.clock.runFor(600000); assert.equal(times, 2, 'a hidden tab asks nothing'); await look(c, true); await c.waitForTimeout(300); assert.equal(times, 3);

  // the database goes away while the page is open, then comes back
  await c.route(/rpc\/travel_shared/, r => r.abort()); await look(c, true); await c.waitForSelector('.live:has-text("Not updating now")'); assert(await c.isVisible('text=Sansevero Chapel'));
  await c.unroute(/rpc\/travel_shared/); await c.click('.live button'); await c.waitForSelector('.live:has-text("Changes show up here")'); await c.context().close(); ok('asks once a minute, not while hidden, and says when it cannot');
}
{ // no answer from the start
  const c = await page(); await c.route(/rpc\/travel_shared/, r => r.abort()); await c.goto(url); await c.waitForSelector('h1:has-text("open the trip now")'); await c.screenshot({ path: 'shots/shared-down-d.png' });
  await c.unroute(/rpc\/travel_shared/); await c.click('button:text-is("Try again")'); await c.waitForSelector('h1:text-is("Naples in spring")'); await c.context().close(); ok('a database that does not answer is not a wrong link, and can be tried again');
}
{ // someone signed in to their own account
  const o = await page(); await o.goto(`${B}/signin`); await signIn(o, 'other@b.c'); await call('travel_add_trip', { p: { name: 'My own trip', start: '2025-01-01', stops: [{ country: 'IT', city: 'Naples', lat: 40.8518, lon: 14.2681 }] } }, 'x.x.token-00000000-0000-4000-8000-000000000002');
  await o.goto(url); await o.waitForSelector('h1:text-is("Naples in spring")'); await o.waitForFunction(() => window.travel.trips?.length === 1 && window.travel.map?.getZoom() > 7); await o.waitForTimeout(600);
  assert(!(await o.innerText('#root')).includes('My own trip')); await o.click('#map', { position: { x: 300, y: 300 } }); await o.waitForTimeout(300); assert(await o.isHidden('#card')); assert.equal(o.url(), url);
  await o.click('#head .home'); await o.waitForSelector('#head nav a[aria-current]'); assert.equal(await robots(o), null); assert.equal(await o.evaluate(() => travel.trips.length), 1); assert(!(await o.innerText('#root')).includes('Naples in spring')); await o.context().close(); ok('someone with their own account sees the shared trip only, and their own trips stay theirs');
}

// ---- a past trip without a plan by day
await go(p, '/trip/12'); await p.click('.sharing .pill'); await p.click('button:text-is("Turn on the link")'); await p.waitForSelector('.share-link'); const past = await p.innerText('.share-link');
{ const c = await page(SIZES.m); await c.goto(past); await c.waitForSelector('.route >> text=Sintra'); assert(!(await c.innerText('#root')).includes('nata')); assert(!(await c.evaluate(() => document.body.classList.contains('wish')))); await c.waitForFunction(() => window.travel.map?.getZoom() > 5); await c.waitForTimeout(1200); await fits(c, 'past'); await c.screenshot({ path: 'shots/shared-past-m.png' });
  await c.setViewportSize(SIZES.d.viewport); await c.waitForTimeout(400); await c.click('[data-zoom=home]'); await c.waitForTimeout(1500); await c.screenshot({ path: 'shots/shared-past-d.png' }); await c.context().close(); ok('a past trip shows its places in order, in blue'); }

// ---- off
await p.keyboard.press('Escape'); await go(p, '/trip/130/bookings'); await p.click('.sharing .pill:text-is("Shared")'); await p.click('button:text-is("Turn off this link for good")'); await p.waitForSelector('.share-panel >> text=The old link no longer works'); assert.equal(await call('travel_shared', { p_token: token }, null), null);
await p.screenshot({ path: 'shots/share-panel-ended-d.png' });
await look(v, false); await look(v, true); await v.waitForSelector('h1:has-text("This link doesn\'t work")'); assert(!(await v.innerText('#root')).includes('Sansevero')); assert(await v.isHidden('#stage'));
await v.evaluate(() => scrollTo(0, 0)); await v.screenshot({ path: 'shots/shared-gone-m.png' }); await v.setViewportSize(SIZES.d.viewport); await v.screenshot({ path: 'shots/shared-gone-d.png' });
await p.click('button:text-is("Turn on the link")'); await p.waitForSelector('.share-link'); const next = await p.innerText('.share-link'); assert.notEqual(next, url);
await v.reload(); await v.waitForSelector('h1:has-text("This link doesn\'t work")'); n = asked.length;
await v.goto(`${B}/shared/nonsense`); await v.waitForSelector('h1:has-text("This link doesn\'t work")'); assert.equal(asked.length, n, 'nonsense is not sent anywhere'); await v.goto(next); await v.waitForSelector('h1:text-is("Naples in spring")'); ok('off means dead, a new link is different, and a wrong one says so');

// ---- the panel on a phone, with the phone's own sheet
for (const [n, o] of Object.entries(SIZES).slice(1)) {
  const c = await page(o); await c.addInitScript(() => { navigator.share = async x => { window.sentOut = x; }; });
  await c.goto(`${B}/signin`); await signIn(c); await go(c, '/trip/130/day/2027-04-18'); await c.waitForTimeout(500); await c.screenshot({ path: `shots/share-button-${n}.png` }); await c.click('.sharing .pill'); await c.waitForSelector('button:text-is("Send the link")'); await c.waitForTimeout(200); await fits(c, `panel-${n}`); await c.screenshot({ path: `shots/share-panel-${n}.png` });
  await c.click('button:text-is("Send the link")'); assert.deepEqual(await c.evaluate(() => window.sentOut), { title: 'Naples in spring', url: next }); await c.context().close();
}
ok('on a phone the link goes to the share sheet');

await b.close(); console.log('share', bad.length ? ['ERRORS', ...new Set(bad)].slice(0, 6) : 'ALL PASSED'); if (bad.length) process.exit(1);
