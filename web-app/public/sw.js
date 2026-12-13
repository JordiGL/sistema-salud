// Service worker de Vitalai: permite abrir la app sin conexión.
// - Archivos estáticos de Next (/_next/static): primero caché (llevan hash, no cambian).
// - Páginas: primero red; sin conexión se usa la última versión guardada. La pantalla en la
//   que se está (?seccion=) no cuenta: es la misma página, y la app la lee de la dirección.
// - Las llamadas a /api nunca se guardan en caché.
// - Cada despliegue trae ficheros nuevos: los guardados hace más de 30 días se borran,
//   para que la caché no crezca sin fin (si aún se usan, se vuelven a descargar).

importScripts('/sw-paths.js');

const CACHE = 'vitalai-v1';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => pruneOldStatic())
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    // Al abrir la app, sin hacer esperar a nadie.
    event.waitUntil(pruneOldStatic());
  }
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

/** Borra los ficheros de /_next/static guardados hace más de MAX_AGE_MS. */
async function pruneOldStatic() {
  const cache = await caches.open(CACHE);
  const now = Date.now();
  for (const request of await cache.keys()) {
    if (!new URL(request.url).pathname.startsWith('/_next/static/')) continue;
    const response = await cache.match(request);
    const saved = Date.parse(response?.headers.get('date') ?? '');
    if (!saved || now - saved > MAX_AGE_MS) await cache.delete(request);
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
      // También sin la pantalla: sirve para cualquiera de ellas sin conexión.
      const key = pageKey(request.url);
      if (key !== request.url) cache.put(key, response.clone());
      // Y como la página de inicio de la app, para abrirla sin conexión.
      const home = homeKey(request.url);
      if (home) cache.put(home, response.clone());
    }
    return response;
  } catch (error) {
    const cached = (await cache.match(request)) ?? (await cache.match(pageKey(request.url)));
    if (cached) return cached;
    throw error;
  }
}

// --- Notificaciones push ---
// La API envía { title, body, url, tag } cuando un registro nuevo está fuera de rango.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data?.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Vitalai', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag,
      // Con la misma etiqueta, la nueva sustituye a la anterior: que vuelva a avisar igualmente.
      renotify: Boolean(data.tag),
      data: { url: data.url || '/' },
    }),
  );
});

// Al tocar la notificación: se abre la app (o se enfoca si ya estaba abierta).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.location.origin));
      if (open) {
        open.navigate(url);
        return open.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
