// Ideas: length, months, budget, deciding, filters, order.
import assert from 'node:assert';
import { launch, signIn, outside } from './_browser.mjs';

const B = process.env.BASE.replace(/\/?$/, '/'), API = process.env.API;
const b = await launch(), bad = [];
const call = async (p, name, data = {}) =>
  (await p.request.post(`${API}/rest/v1/rpc/${name}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const names = p => p.$$eval('.ideas h2', all => all.map(x => x.textContent));
const p = await (await b.newContext({ viewport: { width: 1360, height: 850 } })).newPage();
p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
p.on('pageerror', e => bad.push(e.stack));
p.on('console', m => m.type() === 'error' && !outside(m) && !/status of 400/.test(m.text()) && bad.push(m.text()));
const add = p2 => call(p, 'travel_add_trip', { p: { idea: true, stops: [], ...p2 } });
await add({ name: 'Azores', length_days: 8, months: [5, 6, 9], cost: 21000, currency: 'CZK', verdict: 'yes', notes: 'Hot springs and whales. '.repeat(20), stops: [{ country: 'PT', city: 'Ponta Delgada', lat: 37.74, lon: -25.67 }] });
await add({ name: 'Lapland', length_days: 4, months: [12, 1, 2], cost: 15000, currency: 'CZK', verdict: 'later' });
await add({ name: 'Las Vegas', length_days: 5, months: [3], cost: 40000, currency: 'CZK', verdict: 'no' });
await p.goto(`${B}#signin`); await signIn(p);
const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(400); };
await go('ideas');
assert.deepEqual((await names(p))[0], 'Azores'); assert.equal((await names(p)).at(-1), 'Las Vegas'); assert.equal((await names(p)).length, 5);
assert(await p.isVisible('text=May to June, September')); assert(await p.isVisible('text=December to February')); assert(await p.isVisible('text=8 days, 21,000 CZK'));

// deciding, and taking it back
const georgia = p.locator('.ideas li', { hasText: 'Georgia' });
const stored = async name => (await call(p, 'travel_data')).find(t => t.name === name);
await georgia.locator('[data-answer=yes]').click(); await p.waitForTimeout(300); assert.equal((await stored('Georgia')).verdict, 'yes');
await georgia.locator('[data-answer=yes]').click(); await p.waitForTimeout(300); assert.equal((await stored('Georgia')).verdict, null);

// filters and order
const pick = async (label, item) => { await p.click(`button[aria-label^="${label}"]`); await p.click(`.menu:popover-open >> text="${item}"`); await p.waitForTimeout(100); };
await pick('Month', 'January'); assert.deepEqual(await names(p), ['Lapland']);
await pick('Length', '10 days or more'); assert.deepEqual(await names(p), []); await p.click('text=Show all ideas'); assert.equal((await names(p)).length, 5);
await pick('Order', 'Cheapest first'); assert.deepEqual((await names(p)).slice(0, 3), ['Lapland', 'Azores', 'Las Vegas']);
await p.click('.idea-tools .chip:has-text("Later")'); assert.deepEqual(await names(p), ['Lapland']);
await go('trips'); await go('ideas'); assert.deepEqual(await names(p), ['Lapland'], 'the filter stays');
await p.click('.idea-tools .chip:has-text("All")');

// the form
await go(`edit/${(await stored('Georgia')).id}`);
await p.fill('#length', 'ten'); await p.click('form .actions .btn'); assert(await p.isVisible('text=Write the number of days'));
await p.fill('#length', '10'); await p.click('.good-months [aria-label=September]'); await p.click('.good-months [aria-label=October]'); await p.screenshot({ path: 'shots/ideas-form.png', fullPage: true });
await p.click('form .actions .btn'); await p.waitForSelector('text=Plan this trip');
const g = await stored('Georgia'); assert.deepEqual([g.length_days, g.months], [10, [9, 10]]); assert(await p.isVisible('text=September to October')); assert(await p.isVisible('text=10 days'));
await p.screenshot({ path: 'shots/ideas-one.png' });
await go(''); assert.equal(await p.locator('.ideas >> text=Las Vegas').count(), 0, 'a no is not suggested on the first page');
await go('ideas'); await p.screenshot({ path: 'shots/ideas-d.png', fullPage: true });
await p.setViewportSize({ width: 1900, height: 900 }); await go('trips'); await p.screenshot({ path: 'shots/ideas-wide.png' });
for (const width of [390, 320]) {
  await p.setViewportSize({ width, height: 844 }); await go('ideas');
  assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${width} too wide`);
  await p.screenshot({ path: `shots/ideas-${width}.png`, fullPage: true });
}
assert.deepEqual(bad, []);
await b.close();
