// A trip form that was not saved outlives a closed page.
import assert from 'node:assert/strict';
import { launch, signIn, outside } from './_browser.mjs';

const B = process.env.BASE, API = process.env.API, b = await launch(), bad = [], ok = t => console.log('ok ', t);
const context = await b.newContext({ viewport: { width: 390, height: 844 } });
const fresh = async at => {
  const p = await context.newPage();
  p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
  p.on('pageerror', e => bad.push(e.stack));
  p.on('console', m => m.type() === 'error' && !outside(m) && !/status of 400/.test(m.text()) && bad.push(m.text()));
  await p.goto(`${B}/${at}`);
  return p;
};
let p = await fresh('signin'); await signIn(p);
const go = async h => { await p.evaluate(h => { travel.go('/' + h); }, h); await p.waitForTimeout(300); };
const again = async at => { await p.close({ runBeforeUnload: false }); p = await fresh(at); await p.waitForSelector('body:not(.signed-out) h1'); await p.waitForTimeout(500); };
const trips = async () => (await p.request.post(`${API}/rest/v1/rpc/travel_data`, { data: {}, headers: { Authorization: 'Bearer test' } })).json();
const note = 'text=before the page closed', stored = () => p.evaluate(() => localStorage.getItem('travel.forms'));

await go('new'); await p.fill('#name', 'Half a trip'); await p.fill('#notes', 'Typed on the train'); assert.equal(await p.locator(note).count(), 0);
await again('new'); await p.waitForSelector(note); assert.equal(await p.inputValue('#name'), 'Half a trip'); assert.equal(await p.inputValue('#notes'), 'Typed on the train'); await p.screenshot({ path: 'shots/unfinished.png' }); ok('the form is filled in again after the page closed');
await again(''); await p.waitForSelector('.next >> text=Unfinished trip'); await p.screenshot({ path: 'shots/unfinished-home.png' }); await p.click('.next >> text=Half a trip'); await p.waitForSelector(note); ok('the first page leads back to it');
await p.click('text="Start over"'); assert.equal(await p.inputValue('#name'), ''); assert.equal(await stored(), null);
await p.click('#toast button'); await p.waitForFunction(() => document.getElementById('name').value === 'Half a trip'); assert.equal(await p.locator(note).count(), 0); ok('start over, and Undo');
await again('new'); await p.click('form .actions .btn'); await p.waitForSelector('h1:text-is("Half a trip")'); assert.equal(await stored(), null); assert.equal((await trips()).filter(t => t.name === 'Half a trip').length, 1); ok('saving forgets it');

await go('edit/12'); const name = await p.inputValue('#name'); await p.fill('#name', `${name} again`);
await p.request.post(`${API}/rest/v1/rpc/travel_add_stops`, { data: { p_trip: 12, p_stops: [{ country: 'AT', city: 'Graz', lat: 47.07, lon: 15.44 }] }, headers: { Authorization: 'Bearer test' } });
const before = (await trips()).find(t => t.id === 12).stops.length;
await again('edit/12'); await p.waitForSelector(note); await p.waitForSelector('.stop-head >> text=Graz'); assert.equal(await p.inputValue('#name'), `${name} again`); await p.click('form .actions .btn'); await p.waitForSelector(`h1:text-is("${name} again")`); assert.equal((await trips()).find(t => t.id === 12).stops.length, before); ok('a trip being changed, with a place added meanwhile');
await go('edit/12'); await p.fill('#name', 'No'); await again('edit/12'); await p.click('text="Back to the saved trip"'); await p.waitForFunction(n => document.getElementById('name').value === n, `${name} again`); ok('back to the saved one');

await again('new'); await p.fill('#name', 'Never mind'); await p.click('text="Cancel"'); await p.click('text=Discard changes'); await p.waitForTimeout(300); assert.equal(await stored(), null);
await go('new'); await p.fill('#name', 'Left'); await go('trips'); await p.waitForSelector('#toast >> text=not saved'); assert.equal(await stored(), null); await p.click('#toast button'); await p.waitForFunction(() => document.getElementById('name')?.value === 'Left'); assert.match(await stored(), /Left/); ok('given up is forgotten, brought back is kept');
await go('profile'); await go('new-idea'); await p.fill('#name', 'Secret'); await again('profile'); await p.click('text="Sign out"'); await p.waitForSelector('body.signed-out'); assert.equal(await stored(), null); ok('signing out removes it');
await b.close();
console.log('unfinished', bad.length ? ['ERRORS', ...new Set(bad)].slice(0, 6) : 'ALL PASSED'); if (bad.length) process.exit(1);
