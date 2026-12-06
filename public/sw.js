// Service worker minimal : rend l'appli installable et met en cache les images
// (photos des candidates, icônes). Les pages et l'API passent toujours par le réseau.
const CACHE = 'mf-static-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

// Notifications push (alertes de « Ça pique », duels de tortilla, annonces) : affichées même si l'appli est fermée
self.addEventListener('push', (event) => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
    event.waitUntil(self.registration.showNotification(data.title || 'Miss France', {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: data.tag || 'miss-france',
        renotify: true,
        vibrate: [200, 100, 200, 100, 400],
        data: { url: data.url || '/app.html' }
    }));
});

// Toucher la notification ouvre l'appli (ou la ramène au premier plan) sur la bonne rubrique
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL(event.notification.data?.url || '/app.html', self.location.origin);
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
        const client = list.find(c => new URL(c.url).pathname === url.pathname);
        if (!client) return self.clients.openWindow(url.href);
        client.postMessage({ type: 'mf-go', section: url.hash.slice(1) });
        return client.focus();
    }));
});

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
    if (!url.pathname.startsWith('/img/') && !url.pathname.startsWith('/icons/')) return;
    event.respondWith(
        caches.open(CACHE).then(async (cache) => {
            const hit = await cache.match(event.request);
            if (hit) return hit;
            const response = await fetch(event.request);
            if (response.ok) cache.put(event.request, response.clone());
            return response;
        })
    );
});
