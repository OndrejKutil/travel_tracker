// The page inside the iPhone app, with a stand-in for the app: widgets, reminders, sign-in and settings.
import assert from 'node:assert/strict';
import { launch, outside, signIn } from './_browser.mjs';

const B = process.env.BASE, API = process.env.API, ok = m => console.log('ok ', m), bad = [];
const b = await launch(), c = await b.newContext({ viewport: { width: 390, height: 844 } });
await c.addInitScript(() => {
  const kept = JSON.parse(sessionStorage.phone || '{"lock":false,"notes":"ask","ticks":{}}');
  window.told = []; window.kept = kept;
  const save = () => { sessionStorage.phone = JSON.stringify(kept); };
  window.webkit = { messageHandlers: { travel: { async postMessage({ do: what, with: data }) {
    told.push([what, data]);
    if (what === 'info') return { version: '1.0.1', lock: kept.lock, face: 'Face ID', notes: kept.notes };
    if (what === 'lock') { kept.lock = data; save(); }
    if (what === 'reminders' && data.length) { kept.notes = 'yes'; save(); }
    if (what === 'ticks') { const t = kept.ticks; kept.ticks = {}; save(); return t; }
    if (what === 'signIn') { window.opened = data; return window.answer; }
    return null;
  } } } };
});
const p = await c.newPage(); p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
p.on('pageerror', e => bad.push(e.stack)); p.on('console', m => m.type() === 'error' && !outside(m) && bad.push(m.text()));
await p.clock.install({ time: new Date('2027-04-10T10:00:00') });
const last = what => p.evaluate(w => told.filter(x => x[0] === w).at(-1)?.[1], what);
const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await p.clock.runFor(200); await new Promise(r => setTimeout(r, 60)); } assert.fail(what); };
const call = async (f, data = {}) => (await c.request.post(`${API}/rest/v1/rpc/${f}`, { data, headers: { Authorization: 'Bearer test' } })).json();

await p.goto(B); await p.waitForSelector('text=Use email and password'); assert.equal(await p.locator('#email').count(), 0);
await p.screenshot({ path: 'shots/phone-signin.png' });
await p.evaluate(() => { window.answer = null; }); await p.click('text=Continue with Google');
const url = new URL(await p.evaluate(() => window.opened)); assert.equal(url.searchParams.get('redirect_to'), 'com.ondrejkutil.travel://auth/callback');
assert(await p.isVisible('text=Use email and password')); ok('starts with the ways in; closing the sheet changes nothing');
const token = await (await c.request.post(`${API}/auth/v1/token?grant_type=password`, { data: { email: 'other@b.c', password: 'demo' } })).json();
await p.evaluate(t => { window.answer = `com.ondrejkutil.travel://auth/callback#access_token=${t.access_token}&refresh_token=${t.refresh_token}&expires_in=3600&token_type=bearer`; }, token);
await p.click('text=Continue with Google'); await p.waitForSelector('#head nav a[aria-current]'); assert.equal(p.url(), `${B}/`); ok('signs in with what the sheet brings back');
await p.click('#head .me'); await p.click('text="Sign out"'); await p.waitForSelector('text=Use email and password'); await until('cleared', async () => (await last('widgets')) === null); ok('signing out empties the widgets');

await p.click('text=Use email and password'); await signIn(p); await until('widgets', async () => (await last('widgets'))?.trips?.length);
let w = await last('widgets'); const t = w.trips[0];
assert.equal(t.name, 'Naples and Amalfi'); assert.equal(t.start, '2027-04-17'); assert.equal(t.days.length, 6); assert.equal(t.ride.way, 'plane'); assert.equal(t.from.length, 2); assert.deepEqual(t.missing, ['2027-04-21']); assert(t.days[1].rows.some(r => r.title === 'Sansevero Chapel' && r.at === '12:30'));
assert(w.countries > 5 && w.been.includes('CZ') && w.last.name && /^\w{3} \d{4}$/.test(w.last.when)); ok('the widgets get the trip, the map and the ideas');
let r = await last('reminders'); assert.equal(r.find(x => x.id === `trip-${t.id}`).at, '2027-04-16T18:00'); const fly = r.find(x => x.title === 'Flight at 06:55'); assert.equal(fly.at, '2027-04-17T04:55'); assert.equal(fly.text.slice(0, 32), 'Prague Airport to Naples Airport'); ok('reminders at the right time');

await call('travel_list_save', { p_id: null, p: { trip: 130, list: 'todo', title: 'Insurance', done: false, due: '2027-04-12' } });
await p.reload(); await until('to-do', async () => (await last('widgets'))?.trips[0].todo.length === 1); w = await last('widgets');
assert((await last('reminders')).some(x => x.title === 'Insurance' && x.at === '2027-04-12T09:00'));
await p.evaluate(id => { kept.ticks = { [id]: true }; document.dispatchEvent(new Event('visibilitychange')); }, w.trips[0].todo[0].id);
await until('ticked', async () => (await call('travel_lists')).find(x => x.title === 'Insurance')?.done); await until('gone', async () => !(await last('widgets')).trips[0].todo.length); ok('a tick in the widget reaches the list');

await p.evaluate(() => dispatchEvent(new CustomEvent('native-open', { detail: '/trip/130/lists' }))); await p.waitForSelector('[data-focus="add-todo"]'); assert.equal(new URL(p.url()).pathname, '/trip/130/lists'); ok('a widget opens its page');

await p.evaluate(() => travel.go('/profile')); const lock = p.locator('[role=switch][aria-label="Lock with Face ID"]'); await lock.waitFor(); assert.equal(await lock.getAttribute('aria-checked'), 'false');
await lock.click(); await until('locked', async () => (await lock.getAttribute('aria-checked')) === 'true');
await p.click('[role=switch][aria-label="Before transport"]'); await until('fewer', async () => !(await last('reminders')).some(x => x.id.startsWith('ride-'))); assert((await last('reminders')).length);
await p.locator('h2:text-is("App")').scrollIntoViewIfNeeded(); await p.screenshot({ path: 'shots/phone-settings.png' }); ok('the lock and the reminders in the profile');
await b.close(); console.log('phone', bad.length ? ['ERRORS', ...new Set(bad)].slice(0, 6) : 'ALL PASSED'); if (bad.length) process.exit(1);
