// Minimaler Service Worker: App-Hülle offline verfügbar, Daten immer frisch.
const CACHE = 'miniregen-v10';  // bei jeder Änderung erhöhen
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'karte.js', 'radar.js', 'wetter-symbol.js', 'karte.json', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('miniregen-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Nur eigene Dateien: network-first (keine veralteten Versionen), Cache als Fallback.
// cache: 'no-cache' – GitHub Pages erlaubt Browsern 10 Min Zwischenspeicher; so wird stets beim Server
// nachgefragt (unverändert: kurze 304-Antwort), und eine neue Version greift beim nächsten Öffnen.
// Radar-, Karten- und Geodaten werden nie abgefangen.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
