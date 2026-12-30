// Creating an account, the password mail, the profile and the page where Claude is allowed in.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { launch, signIn, outside } from './_browser.mjs';

const B = process.env.BASE, API = process.env.API;
const b = await launch(), bad = [];
const ok = m => console.log('ok ', m);
const open = async (options = {}) => {
  const p = await (await b.newContext({ viewport: { width: 1360, height: 850 }, acceptDownloads: true, ...options })).newPage();
  p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
  p.on('pageerror', e => bad.push(e.stack));
  // The browser logs every refused request; the refusals here are on purpose.
  p.on('console', m => m.type() === 'error' && !outside(m) && !/status of (400|404|422)/.test(m.text()) && bad.push(m.text()));
  return p;
};
const call = async (p, name, data = {}) =>
  (await p.request.post(`${API}/rest/v1/rpc/${name}`, { data, headers: { Authorization: 'Bearer test' } })).json();
const hash = async (p, h) => { await p.evaluate(h => { travel.go('/'+h); }, h); await p.waitForTimeout(400); };
const shot = async (p, name) => {
  assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${name} is wider than the screen`);
  await p.screenshot({ path: `shots/acc-${name}.png`, fullPage: true });
};
const SIZES = { d: { viewport: { width: 1360, height: 850 } }, m: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  s: { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true } };

// ---- create an account and go straight in
{
  const p = await open();
  await p.goto(B);
  await p.waitForSelector('h1:text-is("Every trip on one map")');
  for (const height of [700, 1400]) { await p.setViewportSize({ width: 1360, height }); assert(await p.evaluate(() => document.querySelector('.show-plan').getBoundingClientRect().top >= innerHeight), 'the first screen is only the globe'); }
  await p.setViewportSize(SIZES.d.viewport);
  for (const [day, stop] of [['Mon', 'Vesuvius'], ['Tue', 'Sorrento to Positano'], ['Sun', 'Sansevero Chapel']]) {
    await p.click(`.show-days button:has-text("${day}")`);
    await p.waitForSelector(`.show-plan li:has-text("${stop}")`);
  }
  for (const img of await p.$$('.show-map img')) {
    await img.scrollIntoViewIfNeeded();
    await p.waitForFunction(i => i.complete && i.naturalWidth > 0, img);
  }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400);
  const shade = () => p.evaluate(() => { const e = document.getElementById('head'), s = getComputedStyle(e); return [e.getBoundingClientRect().top, s.boxShadow !== 'none']; });
  assert.deepEqual(await shade(), [0, false]);
  await p.mouse.move(600, 500); await p.mouse.wheel(0, 900); await p.waitForTimeout(500);
  assert.deepEqual(await shade(), [0, true], 'the bar stays at the top, with a shadow');
  await p.evaluate(() => scrollTo(0, 0));
  for (const [n, o] of Object.entries(SIZES)) { await p.setViewportSize(o.viewport); await p.waitForTimeout(300); await shot(p, `landing-${n}`); }
  await p.click('a:text-is("How to connect Claude")');
  await p.waitForSelector('h1:text-is("Connect Claude")');
  assert((await p.textContent('.address code')).endsWith('/mcp'));
  for (const [n, o] of Object.entries(SIZES)) { await p.setViewportSize(o.viewport); await p.waitForTimeout(300); await shot(p, `claude-${n}`); }
  await p.setViewportSize(SIZES.d.viewport);
  ok('a visitor sees the landing page, its bar while scrolling, and how to connect Claude');
  await p.click('#head .up');
  await p.waitForSelector('h1:text-is("Create account")');

  await p.click('#head .home');
  await p.waitForTimeout(1500);
  const drawn = await p.evaluate(async () => {
    let n = 0;
    const { clearRect } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.clearRect = function (...a) { n++; return clearRect.apply(this, a); };
    await new Promise(r => setTimeout(r, 1000));
    return n;
  });
  assert.equal(drawn, 0, 'a globe nobody touches is not drawn again');
  await p.click('.ask .btn:text-is("Create a free account")');
  await p.waitForSelector('h1:text-is("Create account")');
  ok('the globe rests when nothing changes, and the button leads to sign-up');
  assert.equal(new URL(p.url()).pathname, '/signup');
  await p.click('form .btn');
  await p.waitForSelector('#email-error:has-text("Write your email")');
  await p.fill('#email', 'new@b.c');
  await p.fill('#pass', 'short');
  await p.click('form .btn');
  await p.waitForSelector('#pass-error:has-text("at least 8")');
  assert.equal(await p.getAttribute('#pass', 'aria-invalid'), 'true');
  await p.click('[aria-label="Show password"]');
  assert.equal(await p.getAttribute('#pass', 'type'), 'text');
  await p.click('[aria-label="Hide password"]');
  assert.equal(await p.getAttribute('#pass', 'type'), 'password');
  await shot(p, 'signup-errors');

  await p.fill('#email', 'a@b.c');
  await p.fill('#pass', 'long enough');
  await p.click('form .btn');
  await p.waitForSelector('#email-error:has-text("This email already has an account")');
  await shot(p, 'signup-taken');
  await p.click('a:text-is("Reset the password")');
  await p.waitForSelector('text=Send the link');
  assert.equal(await p.inputValue('#email'), 'a@b.c');
  await p.goto(`${B}/signup`);
  await p.waitForSelector('h1:text-is("Create account")');
  ok('sign up: errors by the field, show and hide, a taken address offers sign in and reset');

  await p.fill('#email', 'new@b.c');
  await p.fill('#pass', 'long enough');
  await p.click('form .btn');
  await p.waitForSelector('h1:text-is("Where have you been?")');
  await p.waitForSelector('text=Add your first trip');
  await p.waitForTimeout(1500);
  await shot(p, 'empty-home-d');
  for (const [n, o] of Object.entries(SIZES).slice(1)) {
    await p.setViewportSize(o.viewport);
    await p.waitForTimeout(600);
    await shot(p, `empty-home-${n}`);
  }
  await p.setViewportSize(SIZES.d.viewport);
  for (const [h, text] of [['trips', 'No trips yet.'], ['ideas', ''], ['places', ''], ['profile', 'Your profile']]) {
    await hash(p, h);
    if (text) await p.waitForSelector(`text=${text}`);
    await shot(p, `empty-${h}`);
  }
  await p.click('button:text-is("Sign out")');
  await signIn(p, 'new@b.c', 'long enough');
  await p.waitForSelector('h1:text-is("Where have you been?")');
  ok('a new account is signed in at once, starts empty, and can sign in again');
  await p.context().close();
}

// ---- should the server want the address confirmed first
{
  const p = await open({ reducedMotion: 'reduce' });   // or the globe would turn for the whole minute
  await p.clock.install();
  await call(p, 'test_confirmation', { on: true });
  await p.goto(`${B}/signup`);
  await p.fill('#email', 'later@b.c');
  await p.fill('#pass', 'long enough');
  await p.click('form .btn');
  await p.waitForSelector('h1:text-is("Check your email")');
  assert.equal(await p.textContent('.address-to'), 'later@b.c');
  assert(await p.isDisabled('button:has-text("Send it again in")'));
  await shot(p, 'check-email');
  for (let i = 0; i < 61; i++) await p.clock.runFor(1000);
  await p.click('button:has-text("Send the email again")');
  await p.waitForSelector('text=Sent again.');
  assert.deepEqual((await call(p, 'test_mails')).map(m => [m.email, m.redirect]), [['later@b.c', `${B}/`], ['later@b.c', `${B}/`]]);
  const s = await call(p, 'test_confirm', { email: 'later@b.c' });
  await p.goto(`${B}/#access_token=${s.access_token}&refresh_token=${s.refresh_token}&type=signup&expires_in=3600`);
  await p.waitForSelector('h1:text-is("Where have you been?")');
  assert(!p.url().includes('token'), p.url());
  await call(p, 'test_confirmation', { on: false });
  ok('fallback: check your email, resend after a wait, the link signs in');
  await p.context().close();
}

// ---- the sign-in page and the password mail
{
  const p = await open();
  const sent = [];
  p.on('request', r => /\/auth\/v1\/recover/.test(r.url()) && sent.push([new URL(r.url()).searchParams.get('redirect_to'), r.postDataJSON()]));
  await p.goto(`${B}/trip/12`);   // an address inside the app asks for the sign-in
  await p.waitForSelector('text=Sign in to see your trips.');
  assert(!(await p.isVisible('.add')), 'no Add a trip when signed out');
  await p.click('text=Forgot your password?');
  await p.fill('#email', 'nobody@b.c');
  await p.click('text=Send the link');
  await p.waitForSelector('text=If this email has an account, a link is on its way.');
  assert.deepEqual(sent, [[`${B}/`, { email: 'nobody@b.c' }]]);
  await p.goto(`${B}/#error_description=Email+link+is+invalid+or+has+expired`);
  await p.waitForSelector('text=That link has expired.');
  assert(!p.url().includes('error'), p.url());
  const s = await (await p.request.post(`${API}/auth/v1/token?grant_type=password`, { data: { email: 'other@b.c', password: 'demo' } })).json();
  await p.goto(`${B}/#access_token=${s.access_token}&refresh_token=${s.refresh_token}&type=recovery`);
  await p.waitForSelector('h1:text-is("Set a new password")');
  assert(!p.url().includes('token'), p.url());
  await p.fill('#newpass', 'short');
  await p.click('form .btn');
  await p.waitForSelector('text=Use at least 8 characters.');
  await p.fill('#newpass', 'a new password');
  await p.click('form .btn');
  await p.waitForSelector('text=Your password is changed');
  await p.waitForSelector('#head nav a[aria-current]');
  ok('forgot password, expired link, set a new password');
  await p.context().close();
}

// ---- Google
{
  const p = await open();
  const s = await (await p.request.post(`${API}/auth/v1/token?grant_type=refresh_token`, { data: { refresh_token: 'refresh-nobody' } })).status();
  assert.equal(s, 400);
  await p.goto(`${B}/#access_token=x.e30.x&refresh_token=someone-elses&expires_in=3600`);
  await p.waitForSelector('.landing');
  assert.equal(await p.evaluate(() => localStorage.getItem('travel.session')), null, 'a link from someone else signs nobody in');
  await call(p, 'test_google', { on: false });
  await p.goto(`${B}/signup`); await p.click('text=Continue with Google');
  await p.waitForSelector('text=Signing in with Google did not finish'); assert.equal(new URL(p.url()).pathname, '/signin'); assert(!p.url().includes('#'));
  assert(!(await p.isVisible('text=That link has expired')));
  await call(p, 'test_google', { on: true });
  await p.goto(`${B}/trips`); await p.click('text=Continue with Google');
  await p.waitForSelector('#head nav a[aria-current]'); assert.equal(p.url(), `${B}/trips`, 'back where it was asked');
  await p.context().close();
  const q = await open(); await q.goto(`${B}/oauth/consent?authorization_id=none`); await q.click('text=Continue with Google');
  await q.waitForSelector('text=This connection request has expired'); assert.equal(q.url(), `${B}/oauth/consent?authorization_id=none`);
  await q.context().close();
  const l = await open(); await l.goto(`${B}/signin`); await signIn(l); await l.waitForSelector('#head .me'); await l.click('#head .me');
  const row = l.locator('.profile li:has(b:text-is("Google"))'), who = () => l.evaluate(() => localStorage.getItem('travel.user')), before = await who();
  await call(l, 'test_google', { on: false }); await row.locator('text=Connect').click();
  await l.waitForSelector('text=Google was not connected. Try again.'); assert.equal(new URL(l.url()).pathname, '/profile');
  await call(l, 'test_google', { on: true }); await row.locator('text=Connect').click();
  await l.waitForSelector('text=Google is connected'); await row.locator('text=someone@gmail.com').waitFor();
  assert.equal(new URL(l.url()).pathname, '/profile'); assert.equal(await who(), before, 'the same account'); assert.equal(await row.locator('button').count(), 0);
  await l.context().close();
  ok('Google signs in and goes back to the same page, a refusal says so, and a link from elsewhere does nothing');
}

// ---- profile
{
  const p = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  await p.goto(B);
  await signIn(p);
  await p.click('#head .me');
  await p.waitForSelector('h1:text-is("Your profile")');
  await p.waitForSelector('.about p:text-is("a@b.c")');
  const facts = await p.locator('.about dl > div').allInnerTexts();
  assert.deepEqual(facts.map(f => f.split(/\n+/)[0]), ['Countries abroad', 'Trips', 'First trip', 'Been there most', 'Farthest from home']);
  assert.match(facts[2], /Iceland, 2018/);
  await p.click('.setting:has(b:text-is("Name")) button');
  await p.fill('#myname', 'Robin');
  await p.click('button:text-is("Save name")');
  await p.waitForSelector('h1:text-is("Robin")');
  await p.click('.setting:has(b:text-is("Currency")) button >> nth=0');
  await p.click('[role=menuitem]:has-text("EUR")');
  await p.waitForSelector('text=EUR, for new trips');
  assert.deepEqual(await call(p, 'travel_profile'), { name: 'Robin', currency: 'EUR' });
  assert.equal((await p.textContent('#head .me')).trim(), 'R');
  await p.click('#head .add');
  await p.waitForSelector('#place');
  assert.equal(await p.evaluate(() => window.travel.draft.currency), 'EUR');
  await hash(p, 'profile');
  await p.click('.setting a:has-text("Connect")');
  await p.click('button:text-is("Copy") >> nth=0');
  await p.waitForSelector('button:text-is("Copied")');
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /\/mcp$/);
  await hash(p, 'profile');
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('.setting button:has-text("Download")')]);
  const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
  assert(JSON.stringify(data).includes('Lisbon and Sintra'), Object.keys(data).join());
  assert(data.account.user.email.includes('@') && data.account.profile.currency === 'EUR' && data.links && data.deleted.trips);
  await p.click('.setting:has(b:text-is("Password")) button');
  await p.fill('#newpass', 'demo');
  await p.click('text=Save new password');
  await p.waitForSelector('text=Use at least 8 characters.');
  for (const [n, o] of Object.entries(SIZES)) {
    await p.setViewportSize(o.viewport);
    await p.waitForTimeout(300);
    await shot(p, `profile-${n}`);
  }
  await p.setViewportSize(SIZES.d.viewport);
  ok('profile: facts, name and currency, address to copy, download, password');

  await hash(p, 'profile');
  await p.click('text=Delete account');
  await p.fill('#confirm', 'wrong@b.c');
  await p.click('text=Delete my account');
  await p.waitForSelector('text=Not deleted:');
  await shot(p, 'delete');
  await p.fill('#confirm', 'a@b.c');
  await p.click('text=Delete my account');
  await p.waitForSelector('.hero');
  assert.equal(await p.evaluate(() => localStorage.getItem('travel.session')), null);
  assert.equal((await call(p, 'travel_data')).length, 0);
  ok('delete account asks for the email, then signs out');
  await p.context().close();
}

// ---- allowing an app in
for (const [n, size] of Object.entries(SIZES)) {
  const p = await open(size);
  const answers = [];
  await p.route(/\/auth\/v1\/oauth\/authorizations\//, async route => {
    const r = route.request();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' };
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (r.url().includes('gone')) return route.fulfill({ status: 404, headers, json: { msg: 'not found' } });
    if (r.method() === 'POST') {
      answers.push(r.postDataJSON().action);
      return route.fulfill({ headers, json: { redirect_url: r.url().includes('script') ? 'javascript:document.title="ran"' : `${B}/icon.svg?answer=${r.postDataJSON().action}` } });
    }
    return route.fulfill({ headers, json: { authorization_id: 'abc', redirect_uri: 'https://claude.ai/api/mcp/auth_callback', scope: 'email', client: { name: 'Claude' } } });
  });
  await p.goto(`${B}/oauth/consent?authorization_id=abc`);
  await p.waitForSelector('text=Sign in to let an app use your trips.');
  await shot(p, `consent-signin-${n}`);
  await p.fill('#email', 'other@b.c');
  await p.fill('#pass', 'a new password');
  await p.click('form .btn');
  await p.waitForSelector('dd:text-is("Claude")');
  assert((await p.textContent('#main')).includes('It can read, add and change your trips, plans, lists and diary. It cannot delete your account.'));
  assert(!/insis/i.test(await p.textContent('body')));
  await shot(p, `consent-${n}`);
  await p.click('button:text-is("Allow")');
  await p.waitForURL(/answer=approve/);
  // Signed in already: no asking again.
  await p.goto(`${B}/oauth/consent?authorization_id=abc`);
  await p.click('button:text-is("Deny")');
  await p.waitForURL(/answer=deny/);
  assert.deepEqual(answers, ['approve', 'deny']); answers.length = 0;
  await p.goto(`${B}/oauth/consent?authorization_id=script`);
  await p.click('button:text-is("Allow")');
  await p.waitForSelector('text=that return address is not allowed');
  assert.notEqual(await p.title(), 'ran');
  await p.goto(`${B}/oauth/consent?authorization_id=gone`);
  await p.waitForSelector('text=This connection request has expired or was already answered.');
  await p.context().close();
}
ok('consent: sign in, what it can do, allow, deny, expired');

await b.close();
console.log('account', bad.length ? ['ERRORS', ...new Set(bad)].slice(0, 6) : 'ALL PASSED');
if (bad.length) process.exit(1);
