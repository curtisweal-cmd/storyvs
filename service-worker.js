const CACHE_NAME = "storyverse-shell-v36";
const APP_SHELL = ["./", "./manifest.webmanifest", "./app-icon.svg", "./favicon.svg"];

self.addEventListener("install", event => {
  event.waitUntil(return caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
}));

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    // Ask the server every time, so a new version shows on the next open.
    // Kept under "./": storyvs.ca's host redirects index.html, and a phone refuses to open a page from a saved redirect.
    event.respondWith(fetch(request, { cache: "no-cache" }).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put("./", copy));
      return response;
    }).catch(() => caches.match("./")));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
});
