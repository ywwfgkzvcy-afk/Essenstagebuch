// Macht die App offline nutzbar. Bei jeder Änderung an der App VERSION erhöhen.
const VERSION = 'esstagebuch-3';
const DATEIEN = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/app.js', 'js/kern.js', 'js/suche.js', 'js/speicher.js', 'js/diagramm.js',
  'data/bls.json', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('esstagebuch-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
