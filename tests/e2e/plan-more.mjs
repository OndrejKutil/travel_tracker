// The day transport arrives, another place for something planned, days off in another country, and the calendar file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { open, go, ok, plan, done, newest } from './_plan.mjs';

const p = await open({ viewport: { width: 1360, height: 1000 } }, 'trip/130/transport');
const call = async (name, data = {}) => (await p.request.post(`${process.env.API}/rest/v1/rpc/${name}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const arrives = () => p.textContent('.when:has-text("Day it arrives") .pick');
const pick = async (label, day) => { await p.click(`.when:has-text("${label}") .pick`); await p.click(`.cal:popover-open [data-key="${day}"]`); };
await p.click('.chip:text-is("Boat")'); await p.fill('#from', 'Naples port'); await p.fill('#to', 'Palermo port'); await pick('Day it leaves', '2027-04-19');
assert.equal((await arrives()).trim(), 'The same day');
await p.fill('#leaves', '20:00'); await p.fill('#arrives', '6:30'); assert.match(await arrives(), /20 Apr/); await p.fill('#leaves', '10:00'); await p.fill('#arrives', '14:00'); assert.match(await arrives(), /19 Apr/); ok('the day follows from the times');
await pick('Day it arrives', '2027-04-17'); await p.click('form .btn'); await p.waitForSelector('text=It arrives before it leaves');
await pick('Day it arrives', '2027-04-20'); await p.screenshot({ path: 'shots/arrives.png' }); await p.click('form .btn'); await p.waitForSelector('.tickets');
let x = newest((await plan(p)).transport); assert.deepEqual([x.leaves_on, x.arrives_on, x.arrives_at], ['2027-04-19', '2027-04-20', '14:00']); await p.waitForSelector('.ticket-head >> text=10:00 to 14:00 the next day'); ok('a day at sea');
await go(p, `trip/130/transport/${x.id}`); await pick('Day it leaves', '2027-04-20'); assert.match(await arrives(), /21 Apr/); await pick('Day it arrives', '2027-04-22'); await p.click('form .btn'); await p.waitForSelector('.ticket-head >> text=10:00 to 14:00 on Thu 22');
x = (await plan(p)).transport.find(y => y.id === x.id); assert.deepEqual([x.leaves_on, x.arrives_on], ['2027-04-20', '2027-04-22']); ok('moving the day it leaves moves the other one; two nights on the way');

await go(p, 'trip/130/day/2027-04-18'); const item = (await plan(p)).items.find(i => i.day === '2027-04-18' && i.lat != null);
await p.route(/photon\.komoot\.io/, r => r.fulfill({ json: { features: [{ properties: { name: 'Certosa di Padula', osm_key: 'historic', osm_value: 'castle', osm_type: 'W', osm_id: 1, countrycode: 'IT', country: 'Italy', city: 'Padula' }, geometry: { coordinates: [15.66, 40.34] } }] } }));
await p.click(`#row-item\\:${item.id} .head`); await p.click('text="Change the place"'); await p.fill('#put', 'Certosa di'); await p.click('#put-results [role=option]:has-text("Certosa di Padula")'); await p.waitForSelector('#toast >> text=is now at Certosa di Padula');
await p.waitForTimeout(900); let now = (await plan(p)).items.find(i => i.id === item.id); assert.deepEqual([now.lat, now.lon, now.title], [40.34, 15.66, item.title]); assert.equal(await p.locator('#put').count(), 0);
await p.click('#toast button'); await p.waitForTimeout(900); now = (await plan(p)).items.find(i => i.id === item.id); assert.deepEqual([now.lat, now.lon, now.kind, now.area], [item.lat, item.lon, item.kind, item.area]); ok('another place for something planned, and Undo');

const facts = () => p.textContent('.plan-title + .muted'); const czech = await facts(); assert.match(czech, /\d days? off work/);
await p.route(/\/api\/holidays/, r => r.fulfill({ json: /country=DE/.test(r.request().url()) ? [{ day: '2027-04-19', name: 'Made up' }] : null }));
await call('travel_set_country', { p_country: 'DE' }); await p.reload(); await p.waitForSelector('.plan-title'); await p.waitForFunction(() => /off work/.test(document.querySelector('.plan-title + .muted').textContent));
const off = s => +/(\d+) days? off work/.exec(s)[1]; assert.equal(off(await facts()), off(czech) - 1);
await call('travel_set_country', { p_country: 'FR' }); await p.reload(); await p.waitForSelector('.plan-title'); await p.waitForTimeout(600); assert.doesNotMatch(await facts(), /off work/); ok('days off by the holidays of the country, and nothing when they are not known');

await go(p, 'trip/130/bookings'); await p.locator('text="Add to calendar"').scrollIntoViewIfNeeded(); await p.screenshot({ path: 'shots/calendar-file.png' });
const [file] = await Promise.all([p.waitForEvent('download'), p.click('text="Add to calendar"')]); assert.match(file.suggestedFilename(), /^Naples.*\.ics$/);
const raw = readFileSync(await file.path(), 'utf8'); assert(raw.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); const text = raw.replace(/\r\n /g, '');
const d = await plan(p), kept = d.stays.filter(s => s.status !== 'option'); assert.equal(text.match(/BEGIN:VEVENT/g).length, 1 + d.transport.length + kept.length); assert.equal(text.match(/END:VEVENT/g).length, 1 + d.transport.length + kept.length);
assert.match(text, /SUMMARY:Boat: Naples port to Palermo port/); assert.match(text, /DTSTART:20270420T100000\r\nDTEND:20270422T140000/); assert(!/SAMPLE/.test(text), 'no booking codes'); assert(!text.includes('undefined') && !text.includes('null')); ok('the calendar file');
await done('more');
