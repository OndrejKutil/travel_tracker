// Stands in for Supabase when testing the page: node supabase.mjs PORT. Sign in as a@b.c or other@b.c, password "demo".
import { createServer } from 'node:http';
import { database, rpc, sample, OWNER, OTHER } from './database.mjs';

const db = await database(); await sample(db);
const users = [OWNER, OTHER], session = u => ({ access_token: `token-${u.id}`, refresh_token: `refresh-${u.id}`, expires_in: 3600, token_type: 'bearer', user: u });
const by = (prefix, token = '') => users.find(u => token === prefix + u.id);
let fail = false, passwords = Object.fromEntries(users.map(u => [u.email, 'demo']));

async function answer(path, q, method, body, token) {
  const me = by('token-', token);
  if (path === '/auth/v1/token') {
    const u = q.get('grant_type') === 'refresh_token' ? by('refresh-', body.refresh_token) : users.find(u => u.email === body.email && passwords[u.email] === body.password);
    return u ? [200, session(u)] : [400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
  }
  if (path === '/auth/v1/user') {
    if (!me) return [401, { msg: 'bad token' }];
    if (method === 'PUT' && body.password) passwords[me.email] = body.password;
    return [200, me];
  }
  if (path === '/auth/v1/recover' || path === '/auth/v1/logout') return [200, {}];
  if (path === '/auth/v1/signup') return [422, { error_code: 'signup_disabled', msg: 'Signups not allowed for this instance' }];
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
  const [status, out] = await answer(url.pathname, url.searchParams, req.method, text ? JSON.parse(text) : {}, req.headers.authorization?.replace('Bearer ', ''));
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(out));
}).listen(Number(process.argv[2] || 8711), '127.0.0.1', () => console.log('ready'));
