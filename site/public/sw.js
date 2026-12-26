// The service worker. It makes the site installable and keeps what has been opened, so the
// site still works on a weak connection or none.
//
// - The page itself and the lists of what the bank holds: from the network, falling back to the
//   kept copy when offline. A stale list would hide topics added since the last visit.
// - Built files under assets/ (their names change when they do): kept copy first.
// - The question bank and the plain pages: kept copy at once, refreshed in the background.
const CACHE = "interview-commons-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(["./", "./favicon.svg", "./bank/index.json"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

const keep = async (request, response) => {
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate" || /\/bank\/(index|[a-z-]+\/search)\.json$/.test(url.pathname)) {
    event.respondWith(fetch(request).then((response) => keep(request, response)).catch(() => caches.match(request).then((kept) => kept ?? caches.match("./"))));
  } else if (url.pathname.includes("/assets/")) {
    event.respondWith(caches.match(request).then((kept) => kept ?? fetch(request).then((response) => keep(request, response))));
  } else {
    event.respondWith(
      caches.match(request).then((kept) => {
        const fresh = fetch(request).then((response) => keep(request, response));
        if (!kept) return fresh;
        fresh.catch(() => undefined); // offline: the kept copy is the answer
        return kept;
      }),
    );
  }
});
