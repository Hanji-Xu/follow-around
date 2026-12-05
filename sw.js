// Follow Around offline cache: once opened, the app and your saved rooms work with no connection.
// Only same-origin files are cached.
const CACHE = "follow-around-v13";
const SHELL = ["./", "index.html", "app.css", "app.js", "vendor/peerjs-1.5.4.min.js", "vendor/qrcode-1.0.0.min.js", "icon.png", "icon.svg", "manifest.webmanifest"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // signalling goes straight to the network
  // network first so updates arrive; cache when offline
  e.respondWith(fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html"))));
});
