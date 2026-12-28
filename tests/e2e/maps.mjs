// Open in maps: the choice of app, a place and a route, and always the same app from the profile.
import assert from 'node:assert/strict';
import { done, go, ok, open } from './_plan.mjs';

const links = p => p.$$eval('.maps-panel li a', x => x.map(a => [a.querySelector('b').textContent, a.href]));
const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true }, 'trip/130/bookings');
await p.context().route(/google\.com|apple\.com|mapy\.com/, r => r.fulfill({ body: 'maps' }));

await p.locator('button.ticket-head:has-text("Room near")').click(); const stay = p.locator('button[aria-haspopup=dialog]:has-text("Open in maps")').first();
await stay.click(); await p.waitForSelector('.maps-panel:popover-open');
let all = await links(p);
assert.deepEqual(all.map(x => x[0]), ['Google Maps', 'Apple Maps', 'Mapy.com']);
for (const [, href] of all) assert.match(decodeURIComponent(href), /4\d\.\d+|1\d\.\d+|=[A-Z]/);
const box = await p.locator('.maps-panel').boundingBox(); assert.equal(Math.round(box.y + box.height), 844); assert(box.width >= 370);
for (const s of ['.maps-panel li a', '.maps-panel button']) for (const e of await p.locator(s).all()) assert((await e.boundingBox()).height >= 44);
await p.screenshot({ path: 'shots/maps-m.png' });
const [tab] = await Promise.all([p.context().waitForEvent('page'), p.click('.maps-panel >> text=Apple Maps')]); await tab.close();
await p.waitForSelector('.maps-panel:popover-open', { state: 'detached' }).catch(() => {}); assert.equal(await p.locator('.maps-panel:popover-open').count(), 0);
await stay.click(); assert.equal((await links(p))[0][0], 'Apple Maps'); await p.waitForSelector('text=Used last time');
await p.keyboard.press('Escape'); assert.match(await p.evaluate(() => document.activeElement.textContent), /Open in maps/); ok('a sheet with three apps, the last one first, and focus comes back');

await p.locator('button.ticket-head:has-text("Naples to")').click(); const ride = p.locator('button[aria-label^="Open Naples to"]');
await ride.click(); const seg = p.locator('.maps-panel .seg button'); await seg.nth(1).click(); assert.equal(await seg.nth(1).getAttribute('aria-pressed'), 'true'); assert.match((await links(p)).find(x => x[0] === 'Google Maps')[1], /origin=.+destination=/);
await p.keyboard.press('Escape'); ok('transport: where it leaves from, or the whole route');

await go(p, 'profile'); await p.click('button[aria-label="Change the maps app"]'); await p.click('.menu:popover-open >> text=Mapy.com'); await p.waitForSelector('text=Opens Mapy.com');
await go(p, 'trip/130/bookings');
await p.locator('button.ticket-head:has-text("Room near")').click(); const [direct] = await Promise.all([p.context().waitForEvent('page'), stay.click()]); assert.match(direct.url(), /mapy\.com\/fnc\/v1\//); assert.equal(await p.locator('.maps-panel:popover-open').count(), 0); ok('one app always, without asking');

const d = await open({ viewport: { width: 1360, height: 900 } }, 'trip/130/bookings');
await d.locator('button.ticket-head:has-text("Room near")').click(); await d.locator('button:has-text("Open in maps")').first().click(); const b = await d.locator('.maps-panel').boundingBox(); assert(b.width <= 360 && b.x >= 0 && b.y + b.height <= 900); await d.screenshot({ path: 'shots/maps-d.png' }); ok('a small panel on a computer');
await done('maps');
