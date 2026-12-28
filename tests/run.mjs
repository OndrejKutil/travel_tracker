// Runs the page's tests, each against its own servers: node run.mjs [name ...]. Build the frontend first.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, readdirSync, mkdirSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';

if (!process.env.CI) setPriority(constants.priority.PRIORITY_BELOW_NORMAL);   // what the person at this computer does goes first
const here = fileURLToPath(new URL('.', import.meta.url)), backend = fileURLToPath(new URL('../backend', import.meta.url));
const win = process.platform === 'win32', own = `${backend}/.venv/${win ? 'Scripts/python.exe' : 'bin/python'}`;
const python = process.env.PYTHON || (existsSync(own) ? own : win ? 'python' : 'python3');
const port = () => new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const start = (cmd, args, opts) => spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
const until = async url => { for (let i = 0; i < 120; i++) { try { await fetch(url); return; } catch { await new Promise(r => setTimeout(r, 250)); } } throw new Error(`${url} did not start`); };

async function run(name) {
  const [db, web] = [await port(), await port()], env = { ...process.env, SUPABASE_URL: `http://localhost:${db}`, SUPABASE_KEY: 'k', API_URL: `http://localhost:${web}`, API: `http://localhost:${db}`, BASE: `http://localhost:${web}` };
  const servers = [start(process.execPath, ['supabase.mjs', String(db)], { cwd: here, env }), start(python, ['-m', 'uvicorn', 'app.main:app', '--port', String(web), '--log-level', 'warning'], { cwd: backend, env })];
  let log = ''; for (const s of servers) { s.stdout.on('data', d => log += d); s.stderr.on('data', d => log += d); }
  try {
    await Promise.all([until(env.API), until(`${env.BASE}/api/health`)]);
    const test = start(process.execPath, [`e2e/${name}.mjs`], { cwd: here, env }); let out = '';
    test.stdout.on('data', d => out += d); test.stderr.on('data', d => out += d);
    const late = setTimeout(() => { out += '\nTOO SLOW'; test.kill(); }, process.env.CI ? 400000 : 150000);
    const code = await new Promise(r => test.on('close', r)); clearTimeout(late);
    console.log(`--- ${name}: ${code === 0 ? 'passed' : 'FAILED'}\n${code === 0 ? '' : out + '\n' + log.slice(-1500)}`);
    return code === 0;
  } finally { servers.forEach(s => s.kill()); }
}
mkdirSync(`${here}shots`, { recursive: true });
const all = readdirSync(`${here}e2e`).filter(f => f.endsWith('.mjs') && !f.startsWith('_')).map(f => f.slice(0, -4));
const AT_ONCE = process.env.CI ? 1 : 3, names = process.argv.slice(2).length ? process.argv.slice(2) : all, results = [];
// The map and the search come from the internet, which sometimes lets a test down: on GitHub each gets a second try.
const tried = async name => (await run(name)) || (!!process.env.CI && (console.log(`${name}: once more`), await run(name)));
for (let i = 0; i < names.length; i += AT_ONCE) results.push(...await Promise.all(names.slice(i, i + AT_ONCE).map(tried)));
process.exit(results.every(Boolean) ? 0 : 1);
