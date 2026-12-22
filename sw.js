'use strict';
// Deliberately cache only the offline notice. Games, PHP, scores, room messages
// and player data always use the network. A new worker waits for open tabs.
const CACHE_PREFIX = 'spielewelt-install-' + encodeURIComponent(new URL(self.registration.scope).pathname) + '-';
const CACHE = CACHE_PREFIX + 'v1';
const OFFLINE = new URL('offline.html', self.registration.scope).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(OFFLINE)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE).map(key => caches.delete(key)))));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(async () => {
    const cached = await caches.match(OFFLINE);
    return cached || new Response('Keine Verbindung. Bitte versuche es erneut, sobald du wieder online bist.', {status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }));
});
