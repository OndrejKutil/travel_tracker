// Without a connection: the page opens, changes wait, also when it is closed, and are sent once, in order.
import assert from 'node:assert/strict';
import { b, bad, go, ok, open } from './_plan.mjs';

const API = process.env.API, B = process.env.BASE;
const p = await open({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' }, 'trip/130/lists');
const c = p.context();
const call = async (f, data = {}) => (await c.request.post(`${API}/rest/v1/rpc/${f}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const todo = async () => (await call('travel_lists')).filter(x => x.trip === 130 && x.list === 'todo');
const plan = async () => (await call('travel_plans')).find(x => x.trip === 130);
const until = async (what, fn) => { for (let i = 0; i < 80; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 100)); } assert.fail(what); };
const line = text => p.waitForSelector(`.no-net >> text=${text}`);
const type = async t => { await p.fill('[data-focus="add-todo"]', t); await p.keyboard.press('Enter'); };

await p.evaluate(() => navigator.serviceWorker.ready.then(r => r.active.state === 'activated' || new Promise(d => { r.active.onstatechange = () => r.active.state === 'activated' && d(); })));
await type('Before'); await until('saved online', async () => (await todo()).some(x => x.title === 'Before'));

await c.setOffline(true); await line('Offline, your copy from');
await type('Adapter'); await type('Sun hat'); await line('Offline, 2 changes to send later');
await p.waitForSelector('li:has-text("Adapter") >> text=Saved on this device');
await p.click('[role=checkbox][aria-label="Adapter"]'); await p.waitForTimeout(900); await line('2 changes');
await p.screenshot({ path: 'shots/offline-m.png' }); ok('changes wait, and one thing changed twice is one change');

await p.reload(); await p.waitForSelector('li:has-text("Sun hat")'); await line('2 changes to send later');
await go(p, 'trip/130/day/2027-04-19'); await p.click('text=Add to this day'); await p.fill('#plan-add', 'Secret beach'); await p.waitForTimeout(500); await p.keyboard.press('Enter');
await p.waitForSelector('.plan .words >> text=Secret beach'); await line('3 changes');
await p.fill('.diary-field textarea', 'No signal here.').catch(() => {}); ok('opens after a reload without a connection, and plans too');

const before = (await plan()).items.length;
await c.setOffline(false); await p.waitForSelector('#toast >> text=changes saved'); await p.waitForSelector('.no-net', { state: 'detached' });
const rows = await todo(); assert.equal(rows.filter(x => x.title === 'Sun hat').length, 1); assert.equal(rows.filter(x => x.title === 'Adapter').length, 1); assert(rows.find(x => x.title === 'Adapter').done);
const items = (await plan()).items; assert.equal(items.length, before + 1); assert.equal(items.find(x => x.title === 'Secret beach').day, '2027-04-19'); ok('sent once each when the connection is back');

// The change arrives but its answer is lost: it must not be added twice.
await go(p, 'trip/130/lists'); let lost = 0;
await c.setOffline(true); await type('Only once'); await line('1 change to send later');
await c.route(/travel_list_save/, async r => { if (lost++) return r.continue(); await r.fetch(); await r.abort(); });
await c.setOffline(false); await until('arrived', async () => (await todo()).some(x => x.title === 'Only once'));
await p.waitForTimeout(500); await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForSelector('#toast >> text=1 change saved');
assert.equal((await todo()).filter(x => x.title === 'Only once').length, 1); await c.unroute(/travel_list_save/); ok('an answer lost on the way does not add it twice');

await c.setOffline(true); await type('Refused'); await type('Taken'); await line('2 changes');
await c.route(/travel_list_save/, r => (r.request().postData().includes('Refused') ? r.fulfill({ status: 400, json: { message: 'the test says no' } }) : r.continue()));
await c.setOffline(false); await p.waitForSelector('#toast >> text=1 change could not be saved: the test says no'); await until('the next one went', async () => (await todo()).some(x => x.title === 'Taken')); await c.unroute(/travel_list_save/); ok('one that is refused does not hold up the rest');

await c.setOffline(true); await type('Left behind'); await go(p, 'profile'); await p.click('text="Sign out"'); await p.waitForSelector('#toast >> text=1 change not sent yet'); assert(await p.isVisible('.no-net')); ok('signing out warns first');

await c.setOffline(false); await b.close();
// The map says only the name of its error for a tile it could not fetch.
const real = bad.filter(x => !/^\w+$|ERR_INTERNET|Failed to load|Failed to fetch|ERR_FAILED/.test(x));
console.log('offline', real.length ? ['ERRORS', ...new Set(real)].slice(0, 6) : 'ALL PASSED'); if (real.length) process.exit(1);
