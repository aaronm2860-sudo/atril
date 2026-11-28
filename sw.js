// Atril: guarda la app y el lector de PDF para que abra sin conexión.
// La página principal se pide primero a la red (así siempre llega la versión nueva) y, sin conexión, sale de la copia guardada.
const CACHE = 'atril-v11';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE);
    await Promise.all(CDN.map(u => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const mine = url.origin === location.origin;
  const cdn = url.hostname === 'cdnjs.cloudflare.com' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!mine && !cdn) return; // Google Drive y el inicio de sesión van directo a la red
  const isPage = mine && (req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname));
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (isPage) { // red primero para la app
      try {
        const r = await fetch(req, { cache: 'no-store' });
        if (r && r.ok) c.put(req, r.clone());
        return r;
      } catch (err) {
        return (await c.match(req, { ignoreSearch: true })) || (await c.match('./index.html')) || Response.error();
      }
    }
    const hit = await c.match(req, { ignoreSearch: mine });
    const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; });
    if (hit) { net.catch(() => {}); return hit; }
    try { return await net; } catch (err) { return Response.error(); }
  })());
});
