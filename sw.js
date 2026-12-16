// Coquille en cache pour l'ouverture hors ligne ; données toujours récupérées en priorité sur le réseau.
const CACHE = 'wafn-v16';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/apple-touch-icon.png', 'sfx/like.mp3', 'sfx/react.mp3', 'sfx/off.mp3', 'sfx/send.mp3', 'sfx/streak.mp3', 'sfx/toggle.mp3', 'sfx/tab.mp3'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== CACHE + '-img').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.destination === 'image' && url.origin !== location.origin) { // photos : cache d'abord, pour lire hors ligne
    // en mode CORS pour voir le statut : une erreur (ex. 429 de Wikimedia) n'est jamais gardée, sinon la photo resterait cassée jusqu'au vidage du cache
    const req = new Request(e.request.url, { mode: 'cors', credentials: 'omit' });
    return e.respondWith(caches.open(CACHE + '-img').then(c => c.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; })
      .catch(() => fetch(e.request))))); // site sans CORS : la photo s'affiche, sans cache
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/api/admin')) return; // données admin jamais en cache
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request))
  );
});

// Notification sans contenu : soit une news envoyée par un proche (message en attente sur le serveur), soit l'édition du matin.
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let m = {};
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) m = await (await fetch('api/social?ep=' + encodeURIComponent(sub.endpoint), { cache: 'no-store' })).json();
    } catch {}
    const opts = { icon: 'icons/icon-192.png?v=2', badge: 'icons/icon-192.png?v=2' };
    if (m.from) return self.registration.showNotification(`${m.from} t'a envoyé une news`, { ...opts, body: m.title, tag: 'sent-' + m.at, data: { url: `./#${m.d}/matin/${m.theme}` } });
    const g = m.morning; // le vrai titre de sa catégorie d'or, sinon le message habituel
    return self.registration.showNotification(g ? `⭐ ${g.cat}` : 'What a f*cking-News', { ...opts, body: g ? `${g.title} · et tes autres news du jour ☕` : 'Tes news du jour sont prêtes ☕', tag: 'edition', data: g ? { url: `./#${g.d}/matin/${g.theme}` } : undefined });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(ws => { const url = e.notification.data?.url || './'; return ws.length ? ws[0].navigate(new URL(url, self.registration.scope).href).then(w => (w || ws[0]).focus()) : clients.openWindow(url); }));
});
