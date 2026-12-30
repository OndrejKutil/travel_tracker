// The calendar: holidays loaded and by hand, best dates by mouse, keyboard and finger, and the next ones on the first page.
import assert from 'node:assert/strict';
import { launch, signIn, outside } from './_browser.mjs';

const B = process.env.BASE, API = process.env.API;
const b = await launch(), bad = [], ok = t => console.log('ok ', t);
const open = async (o, email) => {
  const p = await (await b.newContext(o)).newPage();
  p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
  p.on('pageerror', e => bad.push(e.stack));
  p.on('console', m => m.type() === 'error' && !outside(m) && !/status of 400/.test(m.text()) && bad.push(m.text()));
  await p.clock.setFixedTime('2026-12-30T10:00:00Z');
  // Made up here, so the test does not hang on Nager.Date.
  await p.route(/\/api\/holidays/, r => r.fulfill({ json: /country=CZ&year=2027/.test(r.request().url()) ? [{ day: '2027-03-26', name: 'Good Friday' }, { day: '2027-03-29', name: 'Easter Monday' }, { day: '2027-09-28', name: 'Statehood Day' }] : null }));
  await p.goto(`${B}/signin`); await signIn(p, email);
  return p;
};
const p = await open({ viewport: { width: 1360, height: 850 } });
const call = async (name, data = {}) => (await p.request.post(`${API}/rest/v1/rpc/${name}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const cal = () => call('travel_calendar');
const go = async (x, h) => { await x.evaluate(h => { travel.go('/' + h); }, h); await x.waitForTimeout(300); };
const day = d => `[data-day="${d}"]`;
const inSight = (x, d) => x.waitForFunction(d => { const r = document.querySelector(`[data-day="${d}"]`)?.getBoundingClientRect(), at = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!at?.closest(`[data-day="${d}"]`); }, d);
const fits = async (x, what) => assert(await x.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} is not wider than the screen`);

await p.click('#head nav >> text=Calendar'); await p.waitForSelector('h1:text-is("Best dates")');
assert(await p.isVisible('[role=status]:text-is("2027")'), 'in December, the next year'); assert.deepEqual(await cal(), { country: 'CZ', holidays: [], dates: [] }); ok('starts empty');
await p.screenshot({ path: 'shots/calendar-empty.png' });
await p.click('text=Load holidays for 2027'); await p.waitForSelector('#toast >> text=Added 3 holidays'); assert.equal((await cal()).holidays.length, 3); await p.waitForSelector(`${day('2027-09-28')}.holiday`);
await p.click('#toast button:has-text("Undo")'); await p.waitForSelector('text=Load holidays for 2027'); assert.equal((await cal()).holidays.length, 0);
await p.click('text=Load holidays for 2027'); await p.waitForSelector(`${day('2027-03-26')}.holiday`); ok('loads the holidays of a year, and takes them back');

await p.click('.best-side >> text=Pick dates'); await p.click(day('2027-09-28')); await p.click(day('2027-09-25'));
await p.waitForSelector('.best-now >> text=4 days for 1 day off'); assert.equal(await p.locator('.best-grid .off').count(), 1);
await p.click(day('2027-09-27')); await p.waitForSelector('text=4 days for no days off'); await p.click(day('2027-09-27')); await p.waitForSelector('text=4 days for 1 day off');
await p.fill('#best-note', 'Sea'); await p.screenshot({ path: 'shots/calendar-add.png' }); await p.click('text="Save dates"'); await p.waitForSelector('.best-list li');
let [d] = (await cal()).dates; assert.deepEqual({ ...d, id: 0 }, { id: 0, start: '2027-09-25', end: '2027-09-28', off: ['2027-09-27'], note: 'Sea' }); ok('adds dates, and counts the days off');

const easter = await call('travel_dates_save', { p_id: null, p: { start: '2027-03-26', end: '2027-04-04' } });
await go(p, 'trips'); await p.reload(); await p.waitForSelector('#head nav a[aria-current]'); await go(p, 'calendar'); await inSight(p, '2027-03-26');
assert.deepEqual(await p.$$eval('.best-list b', x => x.map(y => y.textContent)), ['26 Mar to 4 Apr', '25 to 28 Sep'], 'in order');
await p.screenshot({ path: 'shots/calendar.png' });
await p.click('.best-list li:last-child > button'); await inSight(p, '2027-09-25'); assert(p.url().endsWith(`/calendar/${d.id}`)); await fits(p, 'the calendar'); ok('pressing dates goes to them');

await p.click('.best-list >> text="Change"'); await p.waitForSelector('h1:text-is("Change dates")'); assert.equal(await p.inputValue('#best-note'), 'Sea');
await p.click('text="Start over"'); await p.click(day('2027-09-24')); await p.click(day('2027-09-28')); await p.click('text="Save dates"'); await p.waitForSelector('.best-list li >> nth=1');
assert.deepEqual((await cal()).dates[1].off, ['2027-09-24', '2027-09-27']); ok('changes them');
await p.click('.best-list >> text="Remove"'); await p.waitForSelector('#toast >> text=Dates removed'); assert.equal((await cal()).dates.length, 1); await p.click('#toast button:has-text("Undo")'); await p.waitForSelector('.best-list li >> nth=1'); assert.equal((await cal()).dates.length, 2); ok('removes them, and Undo');

await p.click(day('2027-10-28')); await p.waitForSelector('.best-card >> text=A working day'); await p.keyboard.press('Escape'); await p.waitForSelector('.best-card', { state: 'detached' });
await p.keyboard.press('ArrowRight'); assert.equal(await p.evaluate(() => document.activeElement.dataset.day), '2027-10-29'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Enter');
await p.click('text=Mark as a holiday'); await p.fill('#holiday-name', 'Independence Day'); await p.keyboard.press('Enter'); await p.waitForSelector('.best-holidays >> text=Independence Day'); assert.equal((await cal()).holidays.length, 4);
await p.screenshot({ path: 'shots/calendar-holidays.png' });
await p.click('.best-holidays li:has-text("Independence Day") button'); await p.waitForSelector('#toast >> text=Removed Independence Day'); assert.equal((await cal()).holidays.length, 3); ok('a holiday by hand, with the keyboard');
await p.click('.best-country .has-menu > button'); await p.keyboard.press('g'); await p.click('.menu:popover-open >> text="Germany"'); await p.waitForSelector('.best-country >> text=Germany'); assert.equal((await cal()).country, 'DE');
await p.click('text=Load holidays for 2027'); await p.waitForSelector('#toast >> text=No holidays came for Germany'); await call('travel_set_country', { p_country: 'CZ' }); ok('another country, and a service that does not answer');

await go(p, `calendar/${easter}`); await p.click('text="Plan a trip then"'); await p.waitForSelector('#place'); assert.match(await p.textContent('form'), /26 March.*4 April|26 Mar.*4 Apr/s); await go(p, 'trips'); ok('a trip with these dates');
await go(p, ''); await p.waitForSelector('.next:has-text("Next best dates")'); assert.match(await p.textContent('.next:has-text("Next best dates")'), /In 86 days10 days for 4 days off/); await p.screenshot({ path: 'shots/calendar-home.png' });
await p.click('.next:has-text("Next best dates") a'); await inSight(p, '2027-03-26'); ok('the next ones on the first page, and to the calendar');

await call('test_fail', { on: true }); await go(p, 'calendar/new/2027-05-07'); await p.click(day('2027-05-10')); await p.click('text="Save dates"'); await p.waitForSelector('[role=alert]:has-text("the test says no")'); await call('test_fail', { on: false }); ok('says so when it could not save');

for (const [w, h] of [[390, 844], [320, 568]]) {
  const m = await open({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  await m.waitForSelector('.next:has-text("Next best dates")'); await fits(m, 'the first page'); if (w === 390) await m.locator('.next:has-text("Next best dates")').screenshot({ path: 'shots/calendar-home-m.png' });
  await m.locator('.next:has-text("Next best dates") a').tap(); await inSight(m, '2027-03-26'); await fits(m, 'the calendar'); await m.screenshot({ path: `shots/calendar-${w}.png` });
  await m.locator('.best-chips button >> nth=1').tap(); await inSight(m, '2027-09-24');
  await m.locator('.best-bar >> text=Add dates').tap(); await m.waitForSelector('h1:text-is("Add dates")'); await m.locator(day('2027-05-07')).tap(); await m.locator(day('2027-05-10')).tap(); await m.waitForSelector('text=4 days for 2 days off'); await fits(m, 'adding'); await m.screenshot({ path: `shots/calendar-add-${w}.png` });
  const small = await m.$$eval('.best-page button, .best-page a', x => x.filter(y => y.offsetParent && y.getBoundingClientRect().height < 43.5).map(y => y.textContent)); assert.deepEqual(small, [], 'big enough for a finger');
  await m.context().close();
}
ok('on a phone');
const o = await open({ viewport: { width: 390, height: 844 } }, 'other@b.c'); await go(o, 'calendar'); await o.waitForSelector('text=Start with the holidays'); assert.equal(await o.locator('.best-grid .best, .best-grid .holiday').count(), 0); ok('nobody else sees them');
await b.close();
console.log('calendar', bad.length ? ['ERRORS', ...new Set(bad)].slice(0, 6) : 'ALL PASSED'); if (bad.length) process.exit(1);
