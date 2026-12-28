// The page without a mouse: from signing in to a trip, and nothing in use lies under a bar.
import assert from 'node:assert/strict';
import { launch } from './_browser.mjs';

const B = process.env.BASE, b = await launch(), ok = t => console.log('ok', t);
const open = async viewport => { const p = await (await b.newContext({ viewport, reducedMotion: 'reduce' })).newPage(); p.setDefaultTimeout(process.env.CI ? 40000 : 8000); return p; };
const here = p => p.evaluate(() => { const e = document.activeElement; return (e.getAttribute('aria-label') || e.innerText || e.id).trim(); });
const tabTo = async (p, want, most = 40) => { for (let i = 0; i < most; i++) { await p.keyboard.press('Tab'); if ((await here(p)).startsWith(want)) return i + 1; } assert.fail(`Tab never reached ${want}`); };

const p = await open({ width: 1360, height: 850 });
await p.goto(`${B}/signin`); await p.waitForSelector('#email'); await p.focus('#email');
await p.keyboard.type('a@b.c'); await p.keyboard.press('Tab'); await p.keyboard.type('demo'); await p.keyboard.press('Enter');
await p.waitForSelector('h1:text-is("16 countries")'); await p.reload(); await p.waitForSelector('h1:text-is("16 countries")');
assert.equal(await tabTo(p, 'Skip the menu'), 1); const skip = await p.locator('.skip:focus').boundingBox(); assert(skip.height >= 44 && skip.width > 100);
await p.keyboard.press('Enter'); assert.equal(await tabTo(p, 'Abroad'), 1);
await tabTo(p, 'Skip the map', 6); await p.keyboard.press('Enter'); await p.keyboard.press('Tab');
assert(await p.evaluate(() => !!document.activeElement.closest('#body'))); ok('the menu and the map can be skipped');
await tabTo(p, 'Lisbon and Sintra'); await p.keyboard.press('Enter'); await p.waitForSelector('h1:text-is("Lisbon and Sintra")');
assert.equal(await p.evaluate(() => document.activeElement.id), 'main', 'a new page starts at its top'); ok('sign in and open a trip with the keyboard only');
await p.focus('#map canvas'); const at = () => p.evaluate(() => [travel.map.getCenter().lng, travel.map.getZoom()]); const [lng, z] = await at();
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500); await p.keyboard.press('Equal'); await p.waitForTimeout(500); const [lng2, z2] = await at(); assert(lng2 > lng && z2 > z, 'arrows and plus'); ok('arrows move the map, plus zooms');

for (const [name, size] of [['desk', { width: 1360, height: 600 }], ['phone', { width: 390, height: 660 }]]) {
  const q = await open(size); await q.goto(`${B}/signin`); await q.fill('#email', 'a@b.c'); await q.fill('#pass', 'demo'); await q.keyboard.press('Enter'); await q.waitForSelector('#head .me');
  await q.goto(`${B}/new`); await q.waitForSelector('.actions'); await q.evaluate(() => document.getElementById('main').focus());
  for (let i = 0; i < 30; i++) {
    await q.keyboard.press('Tab');
    const s = await q.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(), a = document.querySelector('.actions'); return { in: a.contains(e), stage: !!e.closest('#stage'), what: e.id || e.innerText, bottom: r.bottom, bar: a.getBoundingClientRect().top, top: r.top, head: document.getElementById('head').getBoundingClientRect().bottom }; });
    if (s.in || s.stage) break;
    assert(Math.min(s.bottom, s.top + 44) <= s.bar + 1 &&   // of a tall box, the line written on
      s.top >= s.head - 1, `${name}: ${s.what} lies under a bar ${JSON.stringify(s)}`);
  }
}
ok('no field in use lies under a bar'); await b.close();
