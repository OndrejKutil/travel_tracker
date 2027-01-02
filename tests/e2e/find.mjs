// Searching the trips, ticking countries, and the list of currencies.
import assert from 'node:assert/strict';
import { launch, signIn, outside } from './_browser.mjs';

const B = process.env.BASE, API = process.env.API, b = await launch(), bad = [], ok = t => console.log('ok ', t);
const open = async (o, email) => {
  const p = await (await b.newContext(o)).newPage();
  p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
  p.on('pageerror', e => bad.push(e.stack));
  p.on('console', m => m.type() === 'error' && !outside(m) && !/status of 400/.test(m.text()) && bad.push(m.text()));
  await p.goto(`${B}/signin`); await signIn(p, email);
  return p;
};
const call = async (p, name, data = {}, token = 'test') => (await p.request.post(`${API}/rest/v1/rpc/${name}`, { data, headers: { Authorization: `Bearer ${token}` } })).json();
const go = async (p, h) => { await p.evaluate(h => { travel.go('/' + h); }, h); await p.waitForTimeout(300); };
const fits = async (p, what) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} is not wider than the screen`);
const big = async (p, where) => assert.deepEqual(await p.$$eval(`${where} button, ${where} a`, x => x.filter(y => y.offsetParent && y.getBoundingClientRect().height < 43.5).map(y => y.textContent)), [], 'big enough for a finger');

const p = await open({ viewport: { width: 1360, height: 850 } });
await call(p, 'travel_add_trip', { p: { name: 'Sea week', start: '2019-07', people: ['Žofie'], notes: `${'Long and sunny. '.repeat(20)}The ferry had no coffee. ${'And so on. '.repeat(20)}`, stops: [{ country: 'ES', city: 'Málaga', lat: 36.72, lon: -4.42 }] } });
const sea = (await call(p, 'travel_data')).find(t => t.name === 'Sea week').id;
await call(p, 'travel_diary_save', { p_trip: sea, p_day: '2019-07-04', p_text: 'Octopus for lunch' });
await p.reload(); await p.waitForSelector('#head nav a[aria-current]'); await go(p, 'trips');
const names = () => p.$$eval('.found .what a', x => x.map(y => y.textContent)), why = () => p.textContent('.found small');
const look = async text => { await p.fill('.lookup input', text); };
await look('malaga'); assert.deepEqual(await names(), ['Sea week']); assert.match(await why(), /Málaga, Spain/);
await look('ZOFIE'); assert.deepEqual(await names(), ['Sea week']); assert.equal(await why(), 'With Žofie');
await look('coffee'); const said = await why(); assert.match(said, /^Notes: ….*no coffee.*…$/); assert(said.length < 130);
await look('coffee zofie'); assert.deepEqual(await names(), ['Sea week']); await look('coffee nobody'); await p.waitForSelector('text=Nothing found'); ok('finds places, people and notes, without accents, and every word has to fit');
await look('fjord'); assert.deepEqual(await names(), ['Norwegian fjords']); assert.match(await p.textContent('.found .when'), /Idea/); ok('ideas too');
await look('octopus'); assert.match(await why(), /: Octopus for lunch$/); await p.screenshot({ path: 'shots/find.png' });
await p.click('.found .what a'); await p.waitForSelector('textarea >> nth=0'); assert.equal(new URL(p.url()).pathname, `/trip/${sea}/diary`); await p.goBack(); await p.waitForSelector('.found'); assert.equal(await p.inputValue('.lookup input'), 'octopus'); ok('opens the diary, and Back shows the same list');
await p.click('[aria-label="Clear the search"]'); await p.waitForSelector('.year'); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Search your trips and ideas'); ok('clears');

await go(p, 'new'); await p.click('button[aria-label="Currency"]'); assert(await p.locator('.menu:popover-open button').count() > 50);
await p.keyboard.press('s'); await p.keyboard.press('s'); await p.click('.menu:popover-open >> text="SEK, Swedish Krona"'); await p.fill('#cost', '900'); await p.fill('#name', 'Kiruna'); await p.click('form .btn'); await p.waitForSelector('h1:text-is("Kiruna")'); assert.match(await p.textContent('.facts'), /900 SEK/); ok('more currencies');

// An account with nothing in it yet.
const q = await open({ viewport: { width: 1360, height: 850 } }, 'other@b.c');
await q.click('text=Tick the countries you have been to'); await q.waitForSelector('h1:text-is("Which countries have you been to?")');
await q.click('.tick .btn'); await q.waitForSelector('text=Tick at least one country');
await q.click('.chip:text-is("Italy")'); await q.fill('.lookup input', 'aland'); await q.keyboard.press('Enter'); assert.equal(await q.inputValue('.lookup input'), '');
await q.fill('.lookup input', 'ger'); await q.keyboard.press('Enter'); await q.click('.chip:text-is("France")'); await q.click('.chip:text-is("France")');
await q.waitForSelector('.tick .btn:text-is("Add 3 countries")'); await q.waitForTimeout(700); await q.screenshot({ path: 'shots/tick.png' }); await q.click('.tick .btn');
await q.waitForSelector('#toast >> text=Added 3 countries'); await q.waitForSelector('h1:text-is("3 countries")');
const token = await q.evaluate(() => JSON.parse(localStorage.getItem('travel.session'))).then(r => r.replace('refresh-', 'x.token-'));
const theirs = async () => (await call(q, 'travel_data', {}, token)).map(t => [t.name, t.start, t.stops.map(s => s.country).join()]).sort();
assert.deepEqual(await theirs(), [['Germany', null, 'DE'], ['Italy', null, 'IT'], ['Åland Islands', null, 'AX']]); ok('a tick for each country, by mouse and keyboard');
await q.click('#toast button:has-text("Undo")'); await q.waitForSelector('text=Where have you been?'); assert.deepEqual(await theirs(), []); ok('Undo takes them all back');
await go(q, 'new-countries'); await q.click('.chip:text-is("Italy")'); await call(q, 'test_fail', { on: true }); await q.route(/travel_save_trip/, r => r.fulfill({ status: 400, json: { message: 'the test says no' } })); await q.click('.tick .btn'); await q.waitForSelector('text=Not all saved: the test says no'); await q.waitForSelector('.tick .btn:text-is("Add 1 country")'); await q.unroute(/travel_save_trip/); await call(q, 'test_fail', { on: false }); await q.click('.tick .btn'); await q.waitForSelector('#toast >> text=Added 1 country'); ok('says so when it could not save, and keeps the ticks');
await go(q, 'places'); await q.click('text=Tick more countries'); assert(await q.isDisabled('.chip:text-is("Italy")')); ok('what is on the map already is ticked');

for (const width of [390, 320]) {
  const m = await open({ viewport: { width, height: 700 }, hasTouch: true, isMobile: true }, width === 390 ? 'a@b.c' : 'other@b.c');
  await go(m, 'new-countries'); await m.waitForSelector('.tick .chip'); await fits(m, 'ticking countries'); await big(m, '.tick'); await m.screenshot({ path: `shots/tick-${width}.png` });
  await go(m, 'trips'); await m.fill('.lookup input', 'a'); await m.waitForSelector('.found'); await fits(m, 'searching'); await m.screenshot({ path: `shots/find-${width}.png` });
  await m.context().close();
}
ok('on a phone');
await b.close();
console.log('find', bad.length ? ['ERRORS', ...new Set(bad)].slice(0, 6) : 'ALL PASSED'); if (bad.length) process.exit(1);
