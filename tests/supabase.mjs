// Stands in for Supabase when testing the page: node supabase.mjs PORT. Sign in as a@b.c or other@b.c, password "demo".
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { database, rpc, sample, OWNER, OTHER } from './database.mjs';

const db = await database(); await sample(db);
const users = [OWNER, OTHER], jwt = u => `x.${Buffer.from(JSON.stringify({ sub: u.id, email: u.email })).toString('base64url')}.token-${u.id}`,
  session = u => ({ access_token: jwt(u), refresh_token: `refresh-${u.id}`, expires_in: 3600, token_type: 'bearer', user: u });
const by = (prefix, token = '') => users.find(u => token.split('.').at(-1) === prefix + u.id);
const linked = new Set(), mails = [], waiting = new Set(); // the mails it would have sent; addresses not confirmed yet
let refusing = false, confirming = false, fail = false, passwords = Object.fromEntries(users.map(u => [u.email, 'demo']));

async function answer(path, q, method, body, token, host) {
  const me = by('token-', token);
  if (path === '/auth/v1/token') {
    const u = q.get('grant_type') === 'refresh_token' ? by('refresh-', body.refresh_token) : users.find(u => u.email === body.email && passwords[u.email] === body.password);
    if (u && waiting.has(u.email)) return [400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' }];
    return u ? [200, session(u)] : [400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
  }
  if (path === '/auth/v1/user') {
    if (!me) return [401, { msg: 'bad token' }];
    if (method === 'PUT' && body.password) passwords[me.email] = body.password;
    return [200, { ...me, identities: [{ provider: 'email' }, ...(linked.has(me.id) ? [{ provider: 'google', identity_data: { email: 'someone@gmail.com' } }] : [])] }];
  }
  if (path === '/auth/v1/user/identities/authorize') return me ? [200, { url: `http://${host}/auth/v1/authorize?link=${me.id}&redirect_to=${encodeURIComponent(q.get('redirect_to'))}` }] : [401, { msg: 'bad token' }];
  if (path === '/auth/v1/recover' || path === '/auth/v1/logout') return [200, {}];
  if (path === '/auth/v1/signup') {
    if ((body.password || '').length < 8) return [422, { error_code: 'weak_password', msg: 'Password should be at least 8 characters.' }];
    // Confirmation is off, as in the real project: a session at once, and a taken address is refused.
    if (users.some(u => u.email === body.email)) return [422, { error_code: 'user_already_exists', msg: 'User already registered' }];
    const u = { id: randomUUID(), email: body.email };
    await db.query('insert into auth.users values ($1, $2)', [u.id, u.email]);
    users.push(u); passwords[u.email] = body.password;
    if (!confirming) return [200, session(u)];
    waiting.add(u.email);
    mails.push({ type: 'signup', email: u.email, redirect: q.get('redirect_to') });
    return [200, { id: u.id, email: u.email }];
  }
  if (path === '/auth/v1/resend') {
    if (waiting.has(body.email)) mails.push({ type: body.type, email: body.email, redirect: q.get('redirect_to') });
    return [200, {}];
  }
  // For the tests: the mails so far, and following the link in one.
  if (path === '/rest/v1/rpc/test_mails') return [200, mails];
  if (path === '/rest/v1/rpc/test_confirmation') { confirming = body.on; return [200, null]; }
  if (path === '/rest/v1/rpc/test_google') { refusing = !body.on; return [200, null]; }
  if (path === '/rest/v1/rpc/test_confirm') {
    waiting.delete(body.email);
    return [200, session(users.find(u => u.email === body.email))];
  }
  const name = path.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
  if (name === 'test_fail') { fail = body.on; return [200, null]; }
  if (!name) return [404, { message: path }];
  if (fail && /_(save|arrange|shift|set_deleted|fill|share)$/.test(name)) return [400, { message: 'the test says no' }];
  try { return [200, await rpc(db, me || (token === 'test' ? OWNER : null), name, body)]; } catch (e) { return [e.code === '42501' ? 403 : 400, { code: e.code, message: e.message }]; }
}
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'); let text = ''; for await (const c of req) text += c;
  res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', '*, authorization, apikey, content-type'); res.setHeader('access-control-allow-methods', '*, PUT');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  // Google, which at once says yes, or no after test_google.
  if (url.pathname === '/auth/v1/authorize') {
    const link = users.find(u => u.id === url.searchParams.get('link')), s = session(link || OTHER), back = url.searchParams.get('redirect_to');
    if (link && !refusing) linked.add(link.id);
    return res.writeHead(302, { location: `${back}#${new URLSearchParams(refusing ? { error: 'access_denied', error_description: 'The user denied it' } : { access_token: s.access_token, refresh_token: s.refresh_token, expires_in: 3600, token_type: 'bearer', provider_token: 'g' })}` }).end();
  }
  const [status, out] = await answer(url.pathname, url.searchParams, req.method, text ? JSON.parse(text) : {}, req.headers.authorization?.replace('Bearer ', ''), req.headers.host);
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(out));
}).listen(Number(process.argv[2] || 8711), '127.0.0.1', () => console.log('ready'));
