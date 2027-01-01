// Keeps the app itself on the phone so it opens with no connection.
// Raise VERSION whenever any file below changes, or phones will keep the old one.
const VERSION = 1;
const PREFIX = 'longbox-', CACHE = PREFIX + VERSION;
const FILES = ['./', 'manifest.webmanifest', 'css/app.css',
  ...['app', 'db', 'import', 'zip', 'panels', 'panels-worker', 'reader', 'editor', 'rar-worker'].map(f => `js/${f}.js`),
  ...['inflate.js', 'unrar.js', 'unrar.wasm', 'pdf.js', 'pdf.worker.js'].map(f => `vendor/${f}`),
  ...['barlow-condensed-latin-600-normal', 'barlow-condensed-latin-700-normal', 'barlow-condensed-latin-800-italic', 'barlow-condensed-latin-900-italic', 'barlow-latin-400-normal', 'barlow-latin-500-normal', 'barlow-latin-600-normal'].map(f => `fonts/${f}.woff2`),
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Other apps can share this address, so only this app's own old caches are removed.
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n.startsWith(PREFIX) && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = e.request.mode === 'navigate' ? './' : e.request;
    const hit = await c.match(key, { ignoreSearch: true });
    if (hit) return hit;
    const r = await fetch(e.request);
    if (r.ok && r.status === 200) c.put(key, r.clone());
    return r;
  })());
});
