/* שומר עותק אחרון כדי שהלוח ייפתח גם בלי אינטרנט. קודם תמיד מהרשת, כדי שהזמנים יהיו כמו במסך. */
var NAME = 'mitpalelim-3';
var FILES = ['./', 'app.css', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', '../js/hebcal.min.js', '../js/core.js', '../data.json', '../zmanim.json', '../img/stone.jpg',
  'fonts/heebo-hebrew-500-normal.woff2', 'fonts/heebo-latin-500-normal.woff2', 'fonts/heebo-latin-700-normal.woff2', 'fonts/heebo-latin-900-normal.woff2',
  '../fonts/heebo-hebrew-700-normal.woff2', '../fonts/heebo-hebrew-900-normal.woff2', '../fonts/frank-ruhl-libre-hebrew-900-normal.woff2'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(NAME).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x.indexOf('mitpalelim-') === 0 && x !== NAME; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  var key = e.request.url.split(/[?#]/)[0];
  e.respondWith(caches.open(NAME).then(function (c) {
    // קוד ונתונים — תמיד לבדוק אם יש גרסה חדשה
    var net = (/(\/|\.(js|css|json|webmanifest))$/.test(key) ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request)).then(function (r) { if (r.ok) c.put(key, r.clone()); return r; });
    net.catch(function () { });
    return c.match(key).then(function (old) {
      if (!old) return net;
      // רשת איטית: אחרי 4 שניות מציגים את העותק השמור
      return Promise.race([net.then(function (r) { return r.ok ? r : old; }), new Promise(function (ok) { setTimeout(function () { ok(old); }, 4000); })]).catch(function () { return old; });
    });
  }));
});
