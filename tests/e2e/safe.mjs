// Nothing typed gets lost, accounts stay apart, and the page says what went wrong.
import assert from 'node:assert/strict';
import { launch, outside, signIn } from './_browser.mjs';

const B = process.env.BASE, API = process.env.API, b = await launch(), bad = [], ok = m => console.log('ok ', m);
const context = o => b.newContext({ viewport: { width: 1280, height: 800 }, ...o });
const page = async c => {
  const p = await c.newPage();
  p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
  p.on('pageerror', e => bad.push(`uncaught at ${p.url()}: ${e.stack}`));
  p.on('console', m => m.type() === 'error' && !outside(m) && !/\b400\b|ERR_FAILED|chunk refused/.test(m.text()) && bad.push(`${m.text()} (${m.location().url})`));
  return p;
};
const go = async (p, h) => { await p.evaluate(x => { travel.go('/'+x); }, h); await p.waitForTimeout(250); };
const call = async (p, f, data = {}) => (await p.request.post(`${API}/rest/v1/rpc/${f}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const plan = async p => (await call(p, 'travel_plans')).find(x => x.trip === 130);

{ // a visitor gets the small page only
  const p = await page(await context()), got = [];
  p.on('request', r => got.push(r.url()));
  await p.goto(B); await p.waitForSelector('h1'); await p.waitForTimeout(400);
  assert(!got.some(u => /assets\/map-|countries\.json|openfreemap/.test(u)), 'the map is not fetched for visitors'); await p.close(); ok('the map is only fetched when it is shown');
}

const c = await context(), p = await page(c);
await p.goto(`${B}/signin`); await signIn(p); await p.waitForFunction(() => window.travel.map?.getZoom());

await go(p, 'trip/130/day/2027-04-18'); await p.click('.plan .head >> nth=1');
const before = (await plan(p)).items.length;
await call(p, 'test_fail', { on: true });
await p.fill('#plannote', 'Bring the blue tickets'); await p.waitForSelector('#toast >> text=Not saved');
assert.equal(await p.inputValue('#plannote'), 'Bring the blue tickets');
await call(p, 'test_fail', { on: false }); await p.click('#toast >> text=Try again'); await p.waitForTimeout(400);
assert((await plan(p)).items.some(x => x.notes === 'Bring the blue tickets')); assert.equal((await plan(p)).items.length, before); ok('a note that failed to save stays, and is saved on the second try');

const first = p.locator('.plan .head').first(); await first.click();
const removed = p.locator('.detail .danger'); if (await removed.count()) { await removed.click(); assert.notEqual(await p.evaluate(() => document.activeElement.tagName), 'BODY'); await p.click('#toast >> text=Undo'); await p.waitForTimeout(300); assert.equal((await plan(p)).items.length, before); } ok('removing keeps the keyboard in place, and Undo brings it back');

await go(p, 'trips'); await go(p, 'new'); await p.fill('#name', 'Half written'); await go(p, 'trips');
await p.click('#toast >> text=Go back to them'); await p.waitForSelector('#name'); assert.equal(await p.inputValue('#name'), 'Half written');
await p.click('text=Cancel'); await p.click('text=Discard changes'); await go(p, 'new'); assert.equal(await p.inputValue('#name'), ''); await go(p, 'trips'); ok('a form left by mistake can be brought back, and only then');

const soca = await p.evaluate(() => window.travel.trips.find(t => t.name === 'Soča valley'));
await go(p, `edit/${soca.id}`); await call(p, 'travel_add_stops', { p_trip: soca.id, p_stops: [{ country: 'SI', city: 'Kobarid', lat: 46.25, lon: 13.58 }] });
await p.fill('#notes', 'Edited meanwhile'); await p.click('form .actions .btn'); await p.waitForSelector('.route >> text=Kobarid'); ok('a place Claude added while the form was open stays');

await go(p, 'trip/130/day/2027-04-19'); await p.reload(); await p.waitForSelector('h1:has-text("Naples")'); assert.equal(new URL(p.url()).pathname, '/trip/130/day/2027-04-19');
await p.click('#head nav a:text-is("Places")'); await p.waitForSelector('h1:text-is("Places")'); assert.equal(new URL(p.url()).pathname, '/places'); await p.goBack(); await p.waitForSelector('h1:has-text("Naples")');
await p.goto(`${B}/#trip/130/bookings`); await p.waitForSelector('text=Add transport'); assert.equal(new URL(p.url()).pathname, '/trip/130/bookings'); ok('every page has its own address: reload, back, and links from before');
await go(p, 'nowhere'); await p.waitForSelector('text=Nothing here'); assert.equal(await p.title(), 'Nothing here');
await go(p, 'trip/99999'); await p.waitForSelector('text=Nothing here'); await go(p, 'places'); assert.equal(await p.title(), 'Places'); ok('an address that leads nowhere says so, and pages have titles');

await p.route(/\/api\/places|photon/, r => r.abort()); await go(p, 'trip/130/day/2027-04-18'); await p.click('text=Add to this day'); await p.fill('#plan-add', 'Secret beach');
await p.waitForSelector('text=The search did not answer'); await p.keyboard.press('Enter'); await p.waitForSelector('.plan .words >> text=Secret beach'); await p.unroute(/\/api\/places|photon/); ok('without the search a thing can still be added by name');

await go(p, 'trips'); await p.click('.has-menu button'); await p.waitForSelector('.menu:popover-open'); await p.click('.has-menu button'); await p.waitForTimeout(200); assert.equal(await p.locator('.menu:popover-open').count(), 0); ok('the button closes its menu');

await go(p, 'trip/130'); const q = await page(c); await q.goto(`${B}/profile`); await q.click('text=Sign out'); await q.waitForSelector('#head .in');
await p.waitForSelector('#head .in'); assert.equal(await p.evaluate(() => localStorage.getItem('travel.copy')), null); assert(!(await p.content()).includes('Soča')); ok('signing out signs out every tab and leaves nothing behind');
await go(p, 'signin'); await signIn(p); await q.waitForSelector('#head nav a[aria-current]'); ok('and signing in brings the other tab along');

await p.evaluate(() => { travel.go('/trips'); localStorage.setItem('travel.session', '"gone"'); }); await p.waitForTimeout(200); await p.reload(); await p.waitForSelector('text=You were signed out'); assert.equal(new URL(p.url()).pathname, '/trips');
await signIn(p); await p.waitForSelector('h1:text-is("Trips")'); ok('a session that ran out asks to sign in and comes back to the same page');
await c.close();

{ // the browser keeps nothing
  const o = await context(); await o.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  const s = await page(o); await s.goto(`${B}/signin`); await signIn(s); await go(s, 'trips'); await s.waitForSelector('table, .table, h1:text-is("Trips")'); await o.close(); ok('works when the browser refuses to store anything');
}
{ // the map part does not arrive
  const o = await context(), s = await page(o); await s.route(/assets\/map-.*\.js/, r => r.abort()); await s.goto(`${B}/signin`); await signIn(s);
  await s.waitForSelector('text=The map did not load.'); await go(s, 'trips'); await s.waitForSelector('h1:text-is("Trips")'); await o.close(); ok('without the map the rest works and says so');
}
{ // a narrow phone
  const o = await context({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }), s = await page(o); await s.goto(`${B}/signin`); await signIn(s); await go(s, 'new');
  await s.click('form > fieldset > .when .pick'); await s.waitForSelector('.cal:popover-open'); assert(await s.evaluate(() => { const c = document.querySelector('.cal:popover-open'); return c.scrollWidth <= c.clientWidth; }), 'the calendar fits');
  await s.click('.cal:popover-open [aria-label="Later"]'); assert.equal(await s.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Later'); await o.close(); ok('the calendar fits 320px and keeps the focus');
}
await b.close();
console.log(bad.length ? ['ERRORS', ...new Set(bad)] : 'ALL PASSED');
if (bad.length) process.exit(1);
