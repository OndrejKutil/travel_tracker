// Privacy and terms: open to everyone, linked where they should be, and true about what the browser keeps.
import assert from 'node:assert/strict';
import { launch, outside, signIn } from './_browser.mjs';

const B = process.env.BASE, b = await launch(), bad = [], ok = m => console.log('ok ', m);
const SIZES = { d: { width: 1536, height: 730 }, m: { width: 390, height: 844 }, s: { width: 320, height: 640 } };
const c = await b.newContext({ viewport: SIZES.d }), p = await c.newPage(); p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
p.on('pageerror', e => bad.push(e.stack)); p.on('console', m => m.type() === 'error' && !outside(m) && bad.push(m.text()));
const at = async (path, h1) => { await p.waitForSelector(`h1:text-is("${h1}")`); assert.equal(new URL(p.url()).pathname, path); assert.equal(await p.title(), h1); };

for (const [path, h1] of [['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/sources', 'Sources']]) {
  await p.goto(B + path); await at(path, h1); assert(await p.isVisible(`text=Last updated: ${h1 === 'Privacy' ? '2 January 2027' : '30 December 2026'}`)); if (h1 !== 'Sources') assert(await p.isVisible('text=me@ondrejkutil.com'));
  assert.deepEqual(await p.$$eval('.legal h2', x => x.map(y => parseInt(y.textContent))), Array.from({ length: await p.locator('.legal h2').count() }, (_, i) => i + 1));
  for (const [n, size] of Object.entries(SIZES)) {
    await p.setViewportSize(size); await p.waitForTimeout(200); assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), path + n);
    assert.deepEqual(await p.$$eval('.legal a', x => x.filter(e => e.offsetHeight < 44).map(e => e.textContent)), []);
    await p.screenshot({ path: `shots/legal-${h1.toLowerCase()}-${n}.png` }); await p.screenshot({ path: `shots/legal-${h1.toLowerCase()}-${n}-all.png`, fullPage: true });
  }
  await p.setViewportSize(SIZES.d);
}
ok('the pages open signed out and fit every screen');

await p.goto(B); await p.click('footer a:text-is("Privacy")'); await at('/privacy', 'Privacy'); await p.click('.other-page a'); await at('/terms', 'Terms'); assert.equal(await p.evaluate(() => scrollY), 0);
await p.goto(B); for (const [n, size] of Object.entries(SIZES)) { await p.setViewportSize(size); await p.waitForTimeout(200); await p.locator('footer').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.screenshot({ path: `shots/legal-footer-${n}.png` }); }
await p.setViewportSize(SIZES.d); await p.click('footer a:text-is("Sources")'); await at('/sources', 'Sources'); assert.equal((await p.request.get(B + await p.getAttribute('.other-page a', 'href'))).status(), 200);
await p.goto(B); await p.click('footer a:text-is("Terms")'); await at('/terms', 'Terms');
for (const [n, size] of Object.entries(SIZES)) { await p.setViewportSize(size); await p.goto(`${B}/signup`); await p.waitForSelector('.agree'); assert.deepEqual(await p.$$eval('.agree a', x => x.filter(e => e.offsetHeight < 44).length), 0); await p.waitForTimeout(500); assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth))); await p.screenshot({ path: `shots/legal-signup-${n}.png` }); }
await p.setViewportSize(SIZES.d); await p.click('.agree a:text-is("terms")'); await at('/terms', 'Terms'); await p.goBack(); await p.click('.agree a:text-is("privacy page")'); await at('/privacy', 'Privacy'); ok('linked from the landing page and from creating an account');

await p.goto(`${B}/signin`); await signIn(p); await p.click('#head .me'); await p.waitForSelector('.legal-links');
for (const [n, size] of Object.entries(SIZES)) { await p.setViewportSize(size); await p.waitForTimeout(300); await p.evaluate(() => scrollTo(0, 1e5)); await p.waitForTimeout(200); await p.screenshot({ path: `shots/legal-profile-${n}.png` }); }
await p.setViewportSize(SIZES.d); await p.click('.legal-links a:text-is("Privacy")'); await at('/privacy', 'Privacy'); assert.equal(await p.locator('#head nav [aria-current]').count(), 0); await p.reload(); await at('/privacy', 'Privacy'); ok('and from the profile, for someone signed in');

// What "What stays in your browser" says.
await p.click('#head .home'); await p.waitForSelector('#head nav a[aria-current]'); await p.waitForTimeout(800);
assert.deepEqual(await c.cookies(), []); const keys = () => p.evaluate(() => Object.keys(localStorage).sort());
assert((await keys()).every(k => ['travel.copy', 'travel.scope', 'travel.session', 'travel.user'].includes(k)), String(await keys())); assert.equal(await p.evaluate(() => sessionStorage.length), 0);
await p.click('#head .me'); await p.click('text=Sign out'); await p.waitForSelector('#head .in'); assert((await keys()).every(k => k === 'travel.scope'), String(await keys())); ok('no cookies, and signing out leaves only the map choice');

await b.close(); console.log('legal', bad.length ? ['ERRORS', ...new Set(bad)].slice(0, 6) : 'ALL PASSED'); if (bad.length) process.exit(1);
