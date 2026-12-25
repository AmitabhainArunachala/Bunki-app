/* global self, caches, fetch */
// Offline: the folder the build writes is kept on the device and answered from there first.
const CACHE = 'bunki-whole-__BUILD__';
const FILES = ['./', 'index.html', 'look.css', 'shell.css', 'app.js', 'engine.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      ),
  );
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(caches.match(event.request).then((hit) => hit ?? fetch(event.request)));
});
