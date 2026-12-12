/**
 * Сервис-воркер FIMOK: кэш в памяти браузера.
 * - Тяжёлое и неизменное (3D-модели, картинки, шрифты, Three.js с CDN) — сначала из кэша:
 *   при повторном визите грузится мгновенно, даже без сети.
 * - Код и страница — сначала из сети (чтобы обновления сайта приходили сразу), из кэша — если сети нет.
 * При замене модели или картинки поменяйте VERSION — старый кэш удалится.
 */
const VERSION = 'fimok-v3';
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const isStatic = (url) =>
  /\.(glb|jpg|jpeg|png|webp|avif|woff2?)$/i.test(url.pathname) ||
  url.hostname === 'cdn.jsdelivr.net' ||
  url.hostname === 'fonts.gstatic.com' ||
  url.hostname === 'fonts.googleapis.com';

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') return;
  if (isStatic(url)) { e.respondWith(cacheFirst(req)); return; }
  if (url.origin === self.location.origin) e.respondWith(networkFirst(req));
});
