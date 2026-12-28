// To do and packing inside a trip, and the packing list to reuse.
import assert from 'node:assert/strict';
import { done, go, ok, open, drag } from './_plan.mjs';

const API = process.env.API;
const call = async (p, f, data = {}) => (await p.request.post(`${API}/rest/v1/rpc/${f}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const lists = async (p, trip, list) => (await call(p, 'travel_lists')).filter(x => x.trip === trip && x.list === list);
const titles = async (p, trip, list) => (await lists(p, trip, list)).map(x => x.title);
const until = async (what, fn) => { for (let i = 0; i < 40; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 100)); } assert.fail(what); };
const seen = (p, list) => p.$$eval(`[data-day="${list}"] .plan .words b`, x => x.map(y => y.textContent));
const same = (a, c) => JSON.stringify(a) === JSON.stringify(c);
const nearly = async p => { await p.clock.install({ time: new Date('2027-04-10T10:00:00') }); };

const p = await open({ viewport: { width: 1360, height: 900 } }, 'trip/130');
await nearly(p);
await p.click('.tabs >> text=Lists'); assert.equal(new URL(p.url()).pathname, '/trip/130/lists');

await p.focus('[data-focus="add-todo"]');
for (const t of ['Insurance', 'Boat tickets', 'Call the bank', 'Water the plants']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); }
assert.deepEqual(await seen(p, 'todo'), ['Insurance', 'Boat tickets', 'Call the bank', 'Water the plants']);
await until('four saved', async () => same(await titles(p, 130, 'todo'), ['Insurance', 'Boat tickets', 'Call the bank', 'Water the plants']));
assert.equal(await p.locator('[data-day=todo] .title .muted').textContent(), '4 left'); ok('type, Enter, type the next');

await p.focus('[data-day=todo] .grip >> nth=2'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp');
await until('order saved', async () => (await titles(p, 130, 'todo'))[0] === 'Call the bank');
assert.match(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Move Call the bank/);
await drag(p, '[data-day=todo] li >> text=Insurance', '[data-day=todo] li:last-child', 15);
await until('dragged', async () => same(await titles(p, 130, 'todo'), ['Call the bank', 'Boat tickets', 'Water the plants', 'Insurance']));
await drag(p, '[data-day=todo] li >> text=Insurance', '[data-day=packing] .add-row'); assert.equal((await seen(p, 'todo')).at(-1), 'Insurance'); ok('reorder with the arrow keys and by dragging, never into the other list');

await p.focus('[role=checkbox][aria-label="Boat tickets"]'); await p.keyboard.press('Space');
await p.waitForSelector('text="1 done"'); assert.deepEqual(await seen(p, 'todo'), ['Call the bank', 'Water the plants', 'Insurance']);
assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Water the plants');
await until('tick saved', async () => (await lists(p, 130, 'todo')).find(x => x.title === 'Boat tickets').done);
await p.click('text="1 done"'); await p.click('.gone [role=checkbox]'); await until('back', async () => (await seen(p, 'todo')).length === 4); ok('ticked things step aside, and come back');

await p.click('.head >> text=Insurance'); await p.fill('#rename', 'Travel insurance'); await p.click('.detail .pick'); await p.click('.cal:popover-open [data-key="2027-04-08"]'); await p.click('text=Done editing');
await until('renamed', async () => (await lists(p, 130, 'todo')).some(x => x.title === 'Travel insurance' && x.due === '2027-04-08'));
assert.equal(await p.locator('li:has-text("Travel insurance") small').evaluate(e => getComputedStyle(e).color), 'rgb(240, 168, 160)'); ok('rename, a date, and overdue in red');

await p.click('.head >> text=Call the bank'); await p.click('.detail .danger'); await until('gone', async () => !(await titles(p, 130, 'todo')).includes('Call the bank'));
assert.notEqual(await p.evaluate(() => document.activeElement.tagName), 'BODY');
await p.click('#toast >> text=Undo'); await until('undone', async () => (await titles(p, 130, 'todo'))[0] === 'Call the bank'); assert.equal((await seen(p, 'todo'))[0], 'Call the bank'); ok('remove, and Undo puts it back in place');

// ---- the list to reuse
const pack = '[data-focus="add-packing"]';
await p.focus(pack); for (const t of ['Passport', 'Charger']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); }
await p.click('text="My packing list"'); await p.click('text=Copy 2 things from this trip'); await until('copied', async () => same(await titles(p, null, 'packing'), ['Passport', 'Charger']));
await p.fill(pack, 'Earplugs'); await p.keyboard.press('Enter'); await until('own list', async () => (await titles(p, null, 'packing')).length === 3);
await p.reload(); await p.waitForSelector('h2:text-is("My packing list")'); await until('three after a reload', async () => (await p.$$('.tasks .plan li')).length === 3);   // the kept copy is shown first
await go(p, 'trip/20'); const idea = await p.locator('text=Diary').count(); assert.equal(idea, 0);
await go(p, 'trip/12/lists'); await p.click('text=Add my packing list'); await p.waitForSelector('#toast >> text=Added 3 things'); assert.deepEqual(await seen(p, 'packing'), ['Passport', 'Charger', 'Earplugs']);
await p.click('#toast >> text=Undo'); await until('taken out', async () => !(await titles(p, 12, 'packing')).length);
await go(p, 'trip/130/lists'); await p.click('text=Add my packing list'); await p.waitForSelector('#toast >> text=Added 1 thing'); assert.equal(await p.locator('text=Add my packing list').count(), 0); ok('a packing list to reuse: started from a trip, edited, added to another');

await p.focus(pack); await p.evaluate(() => { const d = new DataTransfer(); d.setData('text', 'Hat\n\nSun cream\nBook'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
await until('pasted', async () => same((await titles(p, 130, 'packing')).slice(-3), ['Hat', 'Sun cream', 'Book'])); ok('a pasted list becomes a thing for each line');

// ---- the database says no
await call(p, 'test_fail', { on: true });
await p.fill(pack, 'Umbrella'); await p.keyboard.press('Enter'); await p.waitForSelector('#toast >> text=Not saved: the test says no'); await p.waitForSelector('li:has-text("Umbrella") >> text=Not saved');
await p.click('[role=checkbox][aria-label="Passport"]'); await p.waitForTimeout(400);
await call(p, 'test_fail', { on: false }); await p.click('#toast >> text=Try again');
await until('saved later', async () => { const l = await lists(p, 130, 'packing'); return l.filter(x => x.title === 'Umbrella').length === 1 && l.find(x => x.title === 'Passport').done; });
await p.reload(); await p.waitForSelector('li:has-text("Umbrella")'); assert.equal(await p.locator('text="Not saved"').count(), 0); ok('what did not save stays, says so, and is saved on the second try');

// ---- something came from Claude, and something was removed there
await call(p, 'travel_list_save', { p_id: null, p: { trip: 130, list: 'todo', title: 'From Claude' } }); await p.reload(); await p.waitForSelector('li:has-text("From Claude")');
const id = (await lists(p, 130, 'todo')).find(x => x.title === 'From Claude').id; await call(p, 'travel_list_set_deleted', { p_ids: [id], p_deleted: true });
await p.click('[role=checkbox][aria-label="From Claude"]'); await p.waitForSelector('text=removed somewhere else'); await until('row leaves', async () => !(await seen(p, 'todo')).includes('From Claude')); ok('one removed somewhere else is not kept');

await p.evaluate(() => { travel.go('/profile'); }); await p.click('text=Sign out'); await p.waitForSelector('#head .in'); assert.equal(await p.evaluate(() => Object.values(localStorage).join().includes('Umbrella')), false); ok('nothing stays after signing out');

// ---- a narrow phone
const m = await open({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }, 'trip/130');
await m.tap('.bottom >> text=Lists'); await m.tap('.which >> text=Packing'); assert.equal(new URL(m.url()).pathname, '/trip/130/lists/packing');
assert.equal(await m.locator('[data-focus="add-todo"]').isVisible(), false);
for (let i = 0; i < 9; i++) { await m.fill(pack, `Thing ${i}`); await m.keyboard.press('Enter'); }
const last = await m.locator('li:has-text("Thing 8")').boundingBox(), field = await m.locator(pack).boundingBox(), bar = await m.locator('.bottom').boundingBox();
assert(last.y + last.height <= field.y + 1 && field.y + field.height <= bar.y, 'the last thing, the field and the tabs are all in view');
assert(await m.evaluate(() => [...document.querySelectorAll('.bottom a')].every(a => a.scrollWidth <= a.clientWidth)) && await m.evaluate(() => document.documentElement.scrollWidth) === 320); ok('320px: one list at a time, the field stays in reach');
await done('lists');
