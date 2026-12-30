const CACHE_NAME = "storyverse-shell-v36";
const APP_SHELL = ["./", "./manifest.webmanifest", "./app-icon.svg", "./favicon.svg"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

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
      // Only the app itself is kept. Another page, such as privacy.html, must not take its place.
      if (["/", "/index.html"].includes(url.pathname.slice(new URL("./", self.location).pathname.length - 1))) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put("./", copy));
      }
      return response;
    }).catch(() => caches.match("./")));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
});

// Alerts for the owner's phone. Storyvs sends them; see supabase/functions/_shared/push.ts.
self.addEventListener("push", event => {
  let alert = {};
  try { alert = event.data.json(); } catch (error) { /* An empty alert still has to show something. */ }
  event.waitUntil(self.registration.showNotification(alert.title || "Storyvs", {
    body: alert.body || "There is something new for you.", tag: alert.tag || "storyvs", renotify: true,
    icon: "./assets/app-icon-192.png", data: { url: alert.url || "./" }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "./", self.registration.scope);
  if (url.origin !== self.location.origin) return;
  // A new window, so an open story is never pulled out from under the writer.
  event.waitUntil(self.clients.openWindow(url.href));
});
