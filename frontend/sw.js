/* Opens the page without a connection. The build fills in the files and the version (vite.config.ts).
   Only the page's own files are kept here: trips are kept by the page, and other services are not touched. */
const FILES = [];
const CACHE = 'page-VERSION';
const known = new Set(FILES);

self.addEventListener('install', e =>
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' }))))),
);
/* This version takes over once every tab with the one before is closed, so nobody loses the files they use. */
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(all => Promise.all(all.filter(k => k.startsWith('page-') && k !== CACHE).map(k => caches.delete(k)))),
  ),
);

const kept = path => caches.open(CACHE).then(c => c.match(path));

/* With a connection the newest page is shown. Without one, or when it is slow, the kept one. */
async function page(request) {
  const copy = await kept('/');
  const fresh = fetch(request);
  if (!copy) return fresh;
  const slow = new Promise(done => setTimeout(done, 4000));
  const answer = await Promise.race([fresh.catch(() => null), slow]);
  return answer && answer.status < 500 ? answer : copy;
}

self.addEventListener('fetch', e => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') {
    // A file opened by itself, like the licences, is not the page.
    if (!/\.\w+$/.test(url.pathname) && !url.pathname.startsWith('/api/')) e.respondWith(page(request));
  } else if (known.has(url.pathname)) e.respondWith(kept(url.pathname).then(hit => hit || fetch(request)));
});
