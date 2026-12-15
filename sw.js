// Coquille en cache pour l'ouverture hors ligne ; données toujours récupérées en priorité sur le réseau.
const CACHE = 'wafn-v6';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/api/admin')) return; // données admin jamais en cache
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request))
  );
});

// Notification du matin (envoyée sans contenu : le texte est ici).
self.addEventListener('push', e => {
  e.waitUntil(self.registration.showNotification('What a f*cking-News', {
    body: 'Tes news du jour sont prêtes ☕', icon: 'icons/icon-192.png?v=2', badge: 'icons/icon-192.png?v=2', tag: 'edition'
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(ws => ws.length ? ws[0].navigate(ws[0].url).then(w => (w || ws[0]).focus()) : clients.openWindow('./')));
});
