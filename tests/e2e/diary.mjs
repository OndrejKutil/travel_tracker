// The diary: writing where the day is, reading the whole trip, and never losing a word.
import assert from 'node:assert/strict';
import { done, go, ok, open } from './_plan.mjs';

const API = process.env.API, B = process.env.BASE;
const call = async (p, f, data = {}) => (await p.request.post(`${API}/rest/v1/rpc/${f}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const text = async (p, trip, day) => (await call(p, 'travel_diary')).find(d => d.trip === trip && d.day === day)?.text;
const until = async (what, fn) => { for (let i = 0; i < 40; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 100)); } assert.fail(what); };
const field = day => `[data-focus="diary-${day}"]`;

const p = await open({ viewport: { width: 1360, height: 900 } }, 'trip/12');
await p.click('text=Diary'); assert.equal(new URL(p.url()).pathname, '/trip/12/diary'); await p.waitForSelector('.diary-day h2');
assert.deepEqual(await p.$$eval('.diary-day h2', x => x.map(y => y.textContent)), ['Sunday 3 May', 'Monday 4 May', 'Tuesday 5 May', 'Wednesday 6 May', 'Thursday 7 May']);
await p.fill(field('2026-05-04'), 'Tram 28 to the end.'); await p.waitForSelector('text="Saved"'); assert.equal(await text(p, 12, '2026-05-04'), 'Tram 28 to the end.'); ok('a finished trip has its diary one press away, and it saves itself');

await p.fill(field('2026-05-05'), 'Half a sent'); await p.goBack(); await p.waitForSelector('.route'); await until('saved on leaving', async () => await text(p, 12, '2026-05-05') === 'Half a sent');
await p.click('text=Diary'); await p.fill(field('2026-05-05'), 'Half a sentence'); await p.reload(); await p.waitForSelector(field('2026-05-05')); await until('saved on closing', async () => await text(p, 12, '2026-05-05') === 'Half a sentence'); assert.equal(await p.inputValue(field('2026-05-05')), 'Half a sentence'); ok('leaving or closing mid-sentence saves');

await p.fill(field('2026-05-04'), ''); await p.waitForSelector('#toast >> text=Cleared Monday 4 May'); assert.equal(await text(p, 12, '2026-05-04'), undefined);
await p.click('#toast >> text=Undo'); await until('put back', async () => await text(p, 12, '2026-05-04') === 'Tram 28 to the end.'); assert.equal(await p.inputValue(field('2026-05-04')), 'Tram 28 to the end.'); ok('clearing a day can be undone');

// ---- the database says no, then the page is closed with the text not saved
await call(p, 'test_fail', { on: true }); await p.fill(field('2026-05-06'), 'Fog in Sintra.'); await p.waitForSelector('.diary-field >> text=Not saved yet: the test says no'); await p.waitForSelector('#toast >> text=Diary not saved');
p.on('dialog', d => d.accept()); const q = await p.context().newPage(); await p.close({ runBeforeUnload: false });
await q.goto(`${B}/trip/12/diary`); await q.waitForSelector(field('2026-05-06')); assert.equal(await q.inputValue(field('2026-05-06')), 'Fog in Sintra.'); assert.equal(await text(q, 12, '2026-05-06'), undefined);
await q.waitForSelector('.diary-field >> text=Not saved yet'); await call(q, 'test_fail', { on: false });
for (let i = 0; i < 100 && await text(q, 12, '2026-05-06') !== 'Fog in Sintra.'; i++) await q.waitForTimeout(100);
assert.equal(await text(q, 12, '2026-05-06'), 'Fog in Sintra.'); await q.waitForSelector('text="Saved"'); assert.equal(await q.evaluate(() => localStorage.getItem('travel.diary')), null); ok('what did not save outlives the closed page and is sent again by itself');

// ---- Claude wrote about the same day meanwhile
await call(q, 'travel_diary_save', { p_trip: 12, p_day: '2026-05-07', p_text: 'From Claude.' }); await q.fill(field('2026-05-07'), 'Mine.'); await q.click('#toast >> text=Keep both');
await until('both', async () => await text(q, 12, '2026-05-07') === 'From Claude.\n\nMine.'); ok('text written somewhere else meanwhile can be kept too');

// ---- signing out with something unsaved asks; signed out by itself keeps it for the same person
await call(q, 'test_fail', { on: true }); await q.fill(field('2026-05-03'), 'Landed.'); await q.waitForSelector('#toast >> text=not saved'); await go(q, 'profile'); await q.click('text=Sign out'); await q.waitForSelector('text=signing out would lose it'); assert.equal(await q.locator('#head .me').isVisible(), true);
await q.evaluate(() => { localStorage.setItem('travel.session', '"gone"'); }); await q.reload(); await q.waitForSelector('text=You were signed out'); await call(q, 'test_fail', { on: false });
await q.fill('#email', 'a@b.c'); await q.fill('#pass', 'demo'); await q.click('form .btn'); await until('sent after signing in', async () => await text(q, 12, '2026-05-03') === 'Landed.');
await go(q, 'profile'); await q.click('text=Sign out'); await q.waitForSelector('#head .in'); assert(!(await q.evaluate(() => Object.values(localStorage).join())).includes('Landed')); ok('signing out never drops it silently, and leaves nothing behind');

// ---- the day view, and trips without days
const m = await open({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }, 'trip/130/diary');
await m.waitForSelector('text=You can start writing on 17 Apr 2027'); assert.equal(await m.locator('textarea').count(), 0);
await go(m, 'trip/8/diary'); await m.waitForSelector('text=no exact dates yet'); await m.tap('text=Add dates'); assert.equal(new URL(m.url()).pathname, '/edit/8');
await go(m, 'trip/12/day/2026-05-04'); assert.equal(await m.inputValue('.day textarea'), 'Tram 28 to the end.'); await m.fill('.day textarea', 'Tram 28, twice.'); await until('from the day', async () => await text(m, 12, '2026-05-04') === 'Tram 28, twice.');
await m.tap('.strip [data-day="2026-05-05"]'); assert.equal(await m.inputValue('.day textarea'), 'Half a sentence');
await call(m, 'travel_diary_save', { p_trip: 12, p_day: '2026-05-09', p_text: 'Home again.' }); await m.reload(); await m.tap('.bottom >> text=Diary'); await m.waitForSelector('text=Outside the dates of this trip');
assert.equal(await m.evaluate(() => document.documentElement.scrollWidth), 320); ok('in the day view, on a phone, without dates and outside them');
await done('diary');
