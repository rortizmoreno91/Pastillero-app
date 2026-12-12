// Service worker de Pastillero: avisos Web Push y funcionamiento sin conexión.
const CACHE = 'pastillero-v2';
// Carpeta donde está publicada la app (termina en /), p. ej. https://usuario.github.io/pastillero-app/
const SCOPE = self.registration.scope;
const at = (p) => new URL(p, SCOPE).href;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([SCOPE, at('manifest.webmanifest'), at('icon-192.png')])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Red primero y, sin conexión, lo último guardado. Así la app abre aunque no haya cobertura.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? SCOPE : req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req.mode === 'navigate' ? SCOPE : req).then((r) => r || caches.match(SCOPE))),
  );
});

self.addEventListener('push', (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { title: 'Pastillero', body: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    self.registration.showNotification(data.title || 'Pastillero', {
      body: data.body || '',
      icon: at('icon-192.png'),
      badge: at('icon-192.png'),
      tag: data.tag || undefined,
      renotify: !!data.tag,
      data: { url: data.url || '' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const raw = (e.notification.data && e.notification.data.url) || '';
  const key = new URL(raw, SCOPE).searchParams.get('toma');
  const url = key ? SCOPE + '?toma=' + key : SCOPE;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(SCOPE));
      if (open) {
        if (key) open.postMessage({ type: 'toma', key });
        return open.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
