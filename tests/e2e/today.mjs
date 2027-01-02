// During a trip: what is next, tonight, what is due, tomorrow and today's diary. The browser's clock is set.
import assert from 'node:assert/strict';
import { signIn, outside } from './_browser.mjs';
import { b, bad, done, ok } from './_plan.mjs';

const API = process.env.API, B = process.env.BASE;
const at = async (time, address, o = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }) => {
  const p = await (await b.newContext(o)).newPage(); p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
  p.on('pageerror', e => bad.push(e.stack)); p.on('console', m => m.type() === 'error' && !outside(m) && bad.push(m.text()));
  await p.clock.install({ time: new Date(time) }); await p.goto(`${B}/${address}`); await signIn(p); await p.waitForSelector('h1'); await p.waitForTimeout(300); return p;
};
const call = async (p, f, data = {}) => (await p.request.post(`${API}/rest/v1/rpc/${f}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const next = p => p.textContent('.big-next'), later = p => p.$$eval('.later b', x => x.map(y => y.textContent));

const p = await at('2027-04-18T11:10:00', 'trip/130');
assert.equal(await next(p), 'Next at 12:30 Sansevero Chapel'); assert.deepEqual(await later(p), ['Spanish Quarter', 'Pizza class']);
await p.waitForSelector('text=Now: Archaeological Museum'); await p.waitForSelector('text=Sunday 18 April, day 2 of 6');
const link = p.locator('.now .btn'); assert.equal(await link.count(), 1); await link.click(); assert.equal(await p.locator('.maps-panel li a').first().getAttribute('href'), `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('40.8493,14.2549')}`); await p.keyboard.press('Escape');
const box = await link.boundingBox(); assert(box.y + box.height < 640 && box.width > 300); assert.equal(await p.locator('#stage').isVisible(), false);
await p.waitForSelector('.now >> text=Room near Via Toledo'); await p.waitForSelector('text=Tomorrow: 09:00 Vesuvius, then 1 more'); await p.screenshot({ path: 'shots/today-m.png' });
assert.equal(await p.$eval('.now', x => getComputedStyle(x).backgroundColor), 'rgba(0, 0, 0, 0)', 'Today lies on the page, without a light card that hides its text'); ok('next, with the way there, the rest, tonight and tomorrow');

await p.clock.fastForward('01:21:00'); await p.waitForFunction(() => document.querySelector('.big-next')?.textContent.includes('Spanish Quarter')); assert.deepEqual(await later(p), ['Pizza class']);
await p.waitForSelector('text=Now: Sansevero Chapel'); ok('moves to the next thing by itself');

for (const [title, due] of [['Print tickets', '2027-04-18'], ['Tell the bank', '2027-04-16'], ['Not yet', '2027-04-20']]) await call(p, 'travel_list_save', { p_id: null, p: { trip: 130, list: 'todo', title, due } });
await p.reload(); await p.waitForSelector('[role=checkbox]'); assert.deepEqual(await p.$$eval('[role=checkbox]', x => x.map(y => y.getAttribute('aria-label'))), ['Print tickets', 'Tell the bank']);
await p.tap('[role=checkbox] >> nth=0'); await p.clock.runFor(900); await p.waitForFunction(() => document.querySelectorAll('[role=checkbox]').length === 1); assert((await call(p, 'travel_lists')).find(x => x.title === 'Print tickets').done); ok('to-dos that are due, ticked right there');

// ---- writing past midnight stays on the day it is about
await p.clock.fastForward('10:00:00'); await p.fill('.now textarea', 'Pizza, twice'); await p.clock.fastForward('02:00:00'); await p.focus('.now textarea'); await p.keyboard.press('End'); await p.keyboard.type(' in one day.'); await p.clock.runFor(1000);
await p.waitForSelector('text="Saved"'); assert.equal((await call(p, 'travel_diary'))[0].day, '2027-04-18'); assert.equal((await call(p, 'travel_diary'))[0].text, 'Pizza, twice in one day.');
await p.evaluate(() => document.activeElement.blur()); await p.waitForSelector('text=Monday 19 April, day 3 of 6'); assert.equal(await next(p), 'Next at 09:00 Vesuvius'); assert.equal(await p.inputValue('.now textarea'), ''); ok('the day turns only when the writing is done');

const q = await at('2027-04-17T06:00:00', 'trip/130/today', { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
assert.equal(await next(q), 'Next at 06:55 Prague Airport to Naples Airport'); assert.deepEqual(await q.$$eval('.codes dd', x => x.map(y => y.textContent)), ['XX 123', 'SAMPLE', '14A']); await q.waitForSelector('text=arrives 08:50'); await q.waitForSelector('text=check in from 15:00');
assert.equal(await q.locator('.bottom a').count(), 5); assert(await q.evaluate(() => [...document.querySelectorAll('.bottom a')].every(a => a.scrollWidth <= a.clientWidth))); assert.equal(await q.evaluate(() => document.documentElement.scrollWidth), 320);
await q.tap('.bottom >> text=Days'); await q.waitForSelector('.strip'); assert.equal(await q.locator('.day h2').textContent(), 'Saturday 17 April'); ok('a flight with its times, number, code and seat; five tabs at 320px');

const w = await at('2027-04-22T09:00:00', 'trip/130', { viewport: { width: 1360, height: 800 } });
assert.equal(await next(w), 'Nothing planned today'); assert.equal(await w.locator('text=Tonight').count(), 0); assert.equal(await w.locator('.tomorrow').count(), 0); assert.equal(await w.locator('#stage').isVisible(), true);
await w.click('.tabs >> text=Days'); await w.waitForSelector('.board'); await w.click('.tabs >> text=Today'); await w.clock.fastForward('15:01:00'); await w.waitForSelector('.route'); ok('the last day; after midnight the trip is over');

for (const [time, sees] of [['2027-04-16T12:00:00', '.strip'], ['2027-04-23T12:00:00', '.route']]) { const x = await at(time, 'trip/130/today'); await x.waitForSelector(sees); assert.equal(await x.locator('text="Today"').count(), 0); }
ok('no Today before the trip or after it');
await done('today');
