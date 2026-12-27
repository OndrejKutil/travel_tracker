// Creating an account, the password mail, the profile and the page where Claude is allowed in.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { launch, signIn, outside } from './_browser.mjs';

const B = process.env.BASE.replace(/\/?$/, '/'), API = process.env.API;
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
const hash = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(400); };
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
  await p.waitForSelector('h1:text-is("Every trip you\'ve taken, on one map")');
  for (const img of await p.$$('.shot img')) {
    await img.scrollIntoViewIfNeeded();
    await p.waitForFunction(i => i.complete && i.naturalWidth > 0, img);
  }
  for (const [n, o] of Object.entries(SIZES)) { await p.setViewportSize(o.viewport); await p.waitForTimeout(300); await shot(p, `landing-${n}`); }
  await p.click('a:text-is("How to connect Claude")');
  await p.waitForSelector('h1:text-is("Connect Claude")');
  assert((await p.textContent('.address code')).endsWith('/mcp'));
  for (const [n, o] of Object.entries(SIZES)) { await p.setViewportSize(o.viewport); await p.waitForTimeout(300); await shot(p, `claude-${n}`); }
  await p.setViewportSize(SIZES.d.viewport);
  ok('a visitor sees the landing page, its pictures and how to connect Claude');
  await p.click('#head .up');
  await p.waitForSelector('h1:text-is("Create account")');
  assert.equal(new URL(p.url()).hash, '#signup');
  await p.click('form .btn');
  await p.waitForSelector('#email-error:has-text("Write your email")');
  await p.fill('#email', 'new@b.c');
  await p.fill('#pass', 'short');
  await p.click('form .btn');
  await p.waitForSelector('#pass-error:has-text("at least 8")');
  assert.equal(await p.getAttribute('#pass', 'aria-invalid'), 'true');
  await p.click('button:has-text("Show")');
  assert.equal(await p.getAttribute('#pass', 'type'), 'text');
  await p.click('button:has-text("Hide")');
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
  await p.goto(`${B}#signup`);
  await p.waitForSelector('h1:text-is("Create account")');
  ok('sign up: errors by the field, show and hide, a taken address offers sign in and reset');

  await p.fill('#email', 'new@b.c');
  await p.fill('#pass', 'long enough');
  await p.click('form .btn');
  await p.waitForSelector('h1:text-is("Where have you been?")');
  assert.equal(new URL(p.url()).hash, '');
  await p.waitForSelector('text=Add your first trip');
  await p.waitForTimeout(1500);
  await shot(p, 'empty-home-d');
  for (const [n, o] of Object.entries(SIZES).slice(1)) {
    await p.setViewportSize(o.viewport);
    await p.waitForTimeout(600);
    await shot(p, `empty-home-${n}`);
  }
  await p.setViewportSize(SIZES.d.viewport);
  for (const [h, text] of [['trips', 'No trips yet.'], ['ideas', ''], ['places', ''], ['profile', 'Profile']]) {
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
  const p = await open();
  await p.clock.install();
  await call(p, 'test_confirmation', { on: true });
  await p.goto(`${B}#signup`);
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
  assert.deepEqual((await call(p, 'test_mails')).map(m => [m.email, m.redirect]), [['later@b.c', B], ['later@b.c', B]]);
  const s = await call(p, 'test_confirm', { email: 'later@b.c' });
  await p.goto(`${B}#access_token=${s.access_token}&refresh_token=${s.refresh_token}&type=signup&expires_in=3600`);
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
  await p.goto(`${B}#trip/12`);   // an address inside the app asks for the sign-in
  await p.waitForSelector('text=Sign in to see your trips.');
  assert(!(await p.isVisible('.add')), 'no Add a trip when signed out');
  await p.click('text=Forgot your password?');
  await p.fill('#email', 'nobody@b.c');
  await p.click('text=Send the link');
  await p.waitForSelector('text=If this email has an account, a link is on its way.');
  assert.deepEqual(sent, [[B, { email: 'nobody@b.c' }]]);
  await p.goto(`${B}#error_description=Email+link+is+invalid+or+has+expired`);
  await p.waitForSelector('text=That link has expired.');
  assert(!p.url().includes('error'), p.url());
  const s = await (await p.request.post(`${API}/auth/v1/token?grant_type=password`, { data: { email: 'other@b.c', password: 'demo' } })).json();
  await p.goto(`${B}#access_token=${s.access_token}&refresh_token=${s.refresh_token}&type=recovery`);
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

// ---- profile
{
  const p = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  await p.goto(B);
  await signIn(p);
  await p.click('#head .me');
  await p.waitForSelector('h1:text-is("Profile")');
  assert.equal(await p.locator('#foot').count(), 0);
  await p.fill('#myname', 'Robin');
  await p.click('.narrow .pill:has-text("CZK")');
  await p.click('[role=menuitem]:has-text("EUR")');
  await p.click('.narrow form .btn');
  await p.waitForSelector('text=Profile saved');
  assert.deepEqual(await call(p, 'travel_profile'), { name: 'Robin', currency: 'EUR' });
  assert.equal((await p.textContent('#head .me')).trim(), 'R');
  await p.click('#head .add');
  await p.waitForSelector('#place');
  assert.equal(await p.evaluate(() => window.travel.draft.currency), 'EUR');
  await hash(p, 'profile');
  await p.click('a:text-is("How to connect Claude")');
  await p.click('button:text-is("Copy") >> nth=0');
  await p.waitForSelector('button:text-is("Copied")');
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /\/mcp$/);
  await hash(p, 'profile');
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('text=Download my trips')]);
  const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
  assert(JSON.stringify(data).includes('Lisbon and Sintra'), Object.keys(data).join());
  await p.click('text=Change password');
  await p.fill('#newpass', 'demo');
  await p.click('text=Save new password');
  await p.waitForSelector('text=Use at least 8 characters.');
  for (const [n, o] of Object.entries(SIZES)) {
    await p.setViewportSize(o.viewport);
    await p.waitForTimeout(300);
    await shot(p, `profile-${n}`);
  }
  await p.setViewportSize(SIZES.d.viewport);
  ok('profile: name and currency, address to copy, download, password');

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
      return route.fulfill({ headers, json: { redirect_url: r.url().includes('script') ? 'javascript:document.title="ran"' : `${B}icon.svg?answer=${r.postDataJSON().action}` } });
    }
    return route.fulfill({ headers, json: { authorization_id: 'abc', redirect_uri: 'https://claude.ai/api/mcp/auth_callback', scope: 'email', client: { name: 'Claude' } } });
  });
  await p.goto(`${B}oauth/consent?authorization_id=abc`);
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
  await p.goto(`${B}oauth/consent?authorization_id=abc`);
  await p.click('button:text-is("Deny")');
  await p.waitForURL(/answer=deny/);
  assert.deepEqual(answers, ['approve', 'deny']); answers.length = 0;
  await p.goto(`${B}oauth/consent?authorization_id=script`);
  await p.click('button:text-is("Allow")');
  await p.waitForSelector('text=that return address is not allowed');
  assert.notEqual(await p.title(), 'ran');
  await p.goto(`${B}oauth/consent?authorization_id=gone`);
  await p.waitForSelector('text=This connection request has expired or was already answered.');
  await p.context().close();
}
ok('consent: sign in, what it can do, allow, deny, expired');

await b.close();
console.log('account', bad.length ? ['ERRORS', ...new Set(bad)].slice(0, 6) : 'ALL PASSED');
if (bad.length) process.exit(1);
