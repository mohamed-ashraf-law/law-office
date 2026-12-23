/* Law office app — service worker.
   Caches only the app shell (html, manifest, icons) so the app opens offline.
   Never caches API calls, signed document links or anything from another origin. */
var CACHE = 'law-shell-v50';
var SHELL = ['./', './index.html', './manifest.webmanifest', './3-icon-192.png', './4-icon-512.png', './5-icon-maskable-512.png', './data/filing.js', './data/templates.js', './data/fees.js', './data/formation.js', './data/criminal.js', './data/civil.js', './data/commercial.js', './data/cheque.js', './data/personal.js', './data/labor.js', './data/admin.js', './data/rental.js', './data/taxes.js', './data/nonmuslim.js', './data/periods.js', './data/courtguide.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () { /* ignore a missing file */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') { return; }
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) { return; }
  if (url.pathname.indexOf(self.registration.scope.replace(self.location.origin, '')) !== 0) { return; }
  var isShell = req.mode === 'navigate' || /\/$/.test(url.pathname) || /\/index\.html$/.test(url.pathname);
  if (isShell) {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match('./index.html'); });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) { return hit; }
      return fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      });
    })
  );
});

/* ---- hearing reminders ---- */
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = {}; }
  var title = d.title || 'جلسة قريبة';
  var opts = {
    body: d.body || '',
    icon: './3-icon-192.png',
    badge: './3-icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    tag: d.tag || 'law-session',
    renotify: false,
    data: { url: d.url || './' }
  };
  e.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url && list[i].url.indexOf(self.registration.scope) === 0 && 'focus' in list[i]) { return list[i].focus(); }
    }
    if (clients.openWindow) { return clients.openWindow(target); }
  }));
});
