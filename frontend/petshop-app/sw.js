/* Appavet service worker — offline app shell.
   Bump CACHE when any shell asset changes so clients pick up the new version. */
'use strict';

var CACHE = 'appavet-shell-v1';
var ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './db.js',
  './jalali.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (k) {
          if (k !== CACHE) return caches.delete(k);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  e.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;

      return fetch(req).then(function (res) {
        // Opportunistically cache same-origin assets and Google Fonts for offline use.
        try {
          var url = new URL(req.url);
          var sameOrigin = url.origin === self.location.origin;
          var isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.host);
          if (res && res.status === 200 && (sameOrigin || isFont)) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
        } catch (err) { /* ignore */ }
        return res;
      }).catch(function () {
        // Offline and not cached: fall back to the app shell for navigations.
        if (req.mode === 'navigate') return caches.match('./index.html');
      });
    })
  );
});
