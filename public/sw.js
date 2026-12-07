// Offline support for the installed app.
//
// - Install precaches the whole app shell for this build: every page, its
//   client navigation data, scripts, styles, icons and the PDF reader. The
//   list and the build id are written into out/sw.js by scripts/build-sw.mjs
//   after `next build` (in development the list is empty).
// - Each build gets its own cache, so files that keep their URL between
//   builds (the PDF worker, pages) never mix versions. Activation deletes
//   only Elevé's older caches.
// - Pages are network-first so deploys show up right away, falling back to
//   the precached page. Other files are cache-first.
// - Cache writes are kept alive with waitUntil so they finish.
const BUILD = "dev";
const PRECACHE = [];
const PREFIX = "eleve-";
const CACHE = `${PREFIX}${BUILD}`;
const scope = new URL(self.registration.scope);
const at = (path) => new URL(path, scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map(at)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Cache a good response, keeping the worker alive until it's written. */
function keep(event, req, res) {
  if (res.ok && res.type === "basic") {
    const copy = res.clone();
    event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)));
  }
  return res;
}

/** The precached page for a navigation: "/library/?x" → "/library/", "/library" → "/library/". */
async function cachedPage(url) {
  const cache = await caches.open(CACHE);
  const path = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  return (
    (await cache.match(url.href, { ignoreSearch: true })) ||
    (await cache.match(new URL(path, url).href, { ignoreSearch: true })) ||
    (await cache.match(at("404.html"))) ||
    (await cache.match(at("app/")))
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== scope.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => keep(event, req, res))
        .catch(async () => (await cachedPage(url)) || Response.error()),
    );
    return;
  }

  // Client navigation data is requested with a cache-busting query.
  const ignoreSearch = url.pathname.endsWith(".txt");
  event.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(req, { ignoreSearch }))
      .then((hit) => hit || fetch(req).then((res) => keep(event, req, res))),
  );
});
