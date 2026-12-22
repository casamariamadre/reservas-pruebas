/* Guarda la app en el móvil para que abra rápido y sin conexión.
   Al publicar cambios, sube el número de VERSION para que los móviles se actualicen. */
var VERSION = 'mmp-v2.32.0'; // 2.32.0
var ARCHIVOS = ['./', 'index.html', 'styles.css', 'plantilla.css', 'database.js', 'documentos.js', 'app.js', 'config.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ARCHIVOS.map(function (a) { return new Request(a, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION && k.indexOf('mmp-v') === 0; /* solo borra versiones antiguas de esta app de PRUEBAS */ }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  // Programa del Excel y de PDF (versión fija): se guardan la primera vez y luego funcionan sin conexión.
  if (e.request.method === 'GET' && url.href.indexOf('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/') === 0) {
    e.respondWith(caches.open('mmp-excel-4.4.0').then(function (c) {
      return c.match(e.request).then(function (g) {
        return g || fetch(e.request).then(function (r) { if (r.ok) c.put(e.request, r.clone()); return r; });
      });
    }));
    return;
  }
  if (e.request.method === 'GET' && url.href.indexOf('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/') === 0) {
    e.respondWith(caches.open('mmp-html2pdf-0.10.1').then(function (c) {
      return c.match(e.request).then(function (g) {
        return g || fetch(e.request).then(function (r) { if (r.ok) c.put(e.request, r.clone()); return r; });
      });
    }));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // las llamadas a Google no se guardan
  // 2.10.1: los archivos de la app se sirven de la copia guardada (se abre al momento y siempre es un juego completo de la misma versión).
  // La versión nueva se instala entera al cambiar VERSION. IMPORTANTE: cualquier cambio en estos archivos exige subir VERSION.
  var ruta = url.pathname.slice(new URL(self.registration.scope).pathname.length) || './';
  if (ARCHIVOS.indexOf(ruta) >= 0) {
    e.respondWith(caches.open(VERSION).then(function (c) { return c.match(ruta); }).then(function (g) { return g || fetch(e.request); }));
    return;
  }
  // Lo demás (páginas de los grupos): red primero; si no hay conexión, la copia guardada.
  e.respondWith(fetch(e.request).then(function (r) {
    var copia = r.clone();
    caches.open(VERSION).then(function (c) { c.put(e.request, copia); });
    return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
