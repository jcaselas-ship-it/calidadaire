// Misión vuelo: la app se abre sin conexión. Los aviones necesitan conexión (son en tiempo real).
// Cambia VERSION si algún día el despliegue no se actualiza en los dispositivos.
const VERSION = 'v1';
const APP = 'app-' + VERSION, EXTRA = 'extra-v1', MAPA = 'mapa-v1';
const MAX_TESELAS = 400;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(APP);
    await cache.addAll(['./', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png']);
    // Los JS y CSS de Vite llevan un código en el nombre: se leen de index.html
    const html = await (await fetch('./', { cache: 'no-store' })).text();
    const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map(m => m[1]);
    await cache.addAll(assets);
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (![APP, EXTRA, MAPA].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function redPrimero(req) {
  try {
    const r = await fetch(req);
    if (r.ok) (await caches.open(APP)).put(req, r.clone());
    return r;
  } catch (_) {
    return (await caches.match(req, { ignoreSearch: true })) || (await caches.match('./')) || Response.error();
  }
}

async function guardadoPrimero(req, nombre, limite) {
  const g = await caches.match(req);
  if (g) return g;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') {
    const c = await caches.open(nombre);
    await c.put(req, r.clone());
    if (limite) {
      const claves = await c.keys();
      for (let i = 0; i < claves.length - limite; i++) await c.delete(claves[i]);
    }
  }
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // Archivos con código en el nombre: no cambian nunca
    if (url.pathname.includes('/assets/')) e.respondWith(guardadoPrimero(req, APP));
    else e.respondWith(redPrimero(req));
  } else if (url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(guardadoPrimero(req, MAPA, MAX_TESELAS));
  } else if (['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'].includes(url.hostname)) {
    e.respondWith(guardadoPrimero(req, EXTRA));
  }
  // OpenSky, adsbdb, Open-Meteo y Wikipedia van siempre a la red.
});
