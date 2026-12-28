import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Writes the service worker with the list of files that open the page without a connection. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const read = (file: string) => readFileSync(new URL(`dist/${file}`, import.meta.url));
    const files = [
      ...readdirSync(new URL('dist/assets', import.meta.url)).map(f => `assets/${f}`),
      ...[
        'countries.json',
        'country-names.json',
        'regions-cz.json',
        'icon.svg',
        'icon-180.png',
        'manifest.webmanifest',
      ],
    ];
    const worker = readFileSync(new URL('sw.js', import.meta.url), 'utf8');
    const hash = createHash('sha256').update(worker);
    for (const f of ['index.html', ...files]) hash.update(f).update(read(f));
    const list = JSON.stringify(['/', ...files.map(f => `/${f}`)]);
    writeFileSync(
      new URL('dist/sw.js', import.meta.url),
      worker
        .replace('FILES = []', `FILES = ${list}`)
        .replace('page-VERSION', `page-${hash.digest('hex').slice(0, 12)}`),
    );
  },
});

export default defineConfig({
  plugins: [react(), offline()],
  // The server's content policy allows nothing inline and only same-origin files.
  build: { assetsInlineLimit: 0, target: 'es2022', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
});
