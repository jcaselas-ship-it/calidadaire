// Calidad del aire: funciona sin conexión con lo último que se haya descargado.
// Cambia VERSION cuando modifiques index.html para que los móviles cojan la versión nueva.
const VERSION = 'v3';
const APP = 'app-' + VERSION, LIBS = 'libs-v1', MAPA = 'mapa-v1';
const MAX_TESELAS = 400;
const BASICOS = ['./', 'index.html', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png'];
const LIBRERIAS = [
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'
  
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    await (await caches.open(APP)).addAll(BASICOS);
    const libs = await caches.open(LIBS);
    await Promise.all(LIBRERIAS.map(u => fetch(u, { mode: 'no-cors' }).then(r => libs.put(u, r)).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (![APP, LIBS, MAPA].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Primero la red; si no hay conexión, lo guardado
async function redPrimero(req, cache) {
  try {
    const r = await fetch(req);
    if (r.ok) (await caches.open(cache)).put(req, r.clone());
    return r;
  } catch (_) {
    return (await caches.match(req, { ignoreSearch: true })) || Response.error();
  }
}

// Primero lo guardado; si no está, se descarga y se guarda
async function guardadoPrimero(req, cache, limite) {
  const g = await caches.match(req);
  if (g) return g;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') {
    const c = await caches.open(cache);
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
  if (url.origin === location.origin) e.respondWith(redPrimero(req, APP));
  else if (url.hostname === 'tile.openstreetmap.org') e.respondWith(guardadoPrimero(req, MAPA, MAX_TESELAS));
  else if (url.hostname === 'cdnjs.cloudflare.com' || url.hostname === 'cdn.jsdelivr.net') e.respondWith(guardadoPrimero(req, LIBS));
  // Open-Meteo va directo a la red: la página guarda sus propios datos por si no hay conexión.
});
