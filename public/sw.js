// Offline support for the installed app.
//
// - Install precaches the whole app shell for this build: every page, its
//   client navigation data, scripts, styles, icons and the PDF reader. The
//   list and the build id are written into out/sw.js by scripts/build-sw.mjs
//   after `next build` (in development the list is empty).
// - Each build gets its own cache, so files that keep their URL between
//   builds (pages, workers) never mix versions. Activation deletes only
//   Elevé's older caches, but keeps the last build's versioned files (their
//   names change with their content): a tab still open on that build loads
//   its PDF, Word and import code on first use, after the host has dropped it.
// - A posting shared to the app is kept on the device and handed to the page
//   (src/lib/shared-in.ts). Its text never goes into a request, and pages are
//   fetched and cached without their query.
// - Pages are network-first so deploys show up right away, falling back to
//   the precached page. Other files are cache-first.
// - Cache writes are kept alive with waitUntil so they finish.
const BUILD = "dev";
const PRECACHE = [];
const PREFIX = "eleve-";
const CACHE = `${PREFIX}${BUILD}`;
const PREVIOUS = `${PREFIX}previous`;
const SHARE = `${PREFIX}share`;
const SHARE_KEY = "/__shared";
const VERSIONED = /\/_next\/static\/|\/pdf\.worker\.[\d.]+\.min\.mjs$/;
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

/** Delete older builds' caches, keeping the versioned files of the one that was just replaced. */
async function retire() {
  const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && ![CACHE, PREVIOUS, SHARE].includes(k));
  if (!old.length) return;
  await caches.delete(PREVIOUS);
  for (const name of old) {
    try {
      const from = await caches.open(name);
      const files = (await from.keys()).filter((r) => VERSIONED.test(new URL(r.url).pathname));
      if (files.length) {
        const to = await caches.open(PREVIOUS);
        for (const r of files) {
          const res = await from.match(r);
          if (res) await to.put(r, res);
        }
      }
    } catch {
      // No room for both: the new build matters more.
      await caches.delete(PREVIOUS);
    }
    await caches.delete(name);
  }
}

self.addEventListener("activate", (event) => {
  event.waitUntil(retire().then(() => self.clients.claim()));
});

/** Keep a shared posting for the page to read, then open the app at an address without it. */
async function takeShare(read) {
  try {
    const cache = await caches.open(SHARE);
    await cache.put(SHARE_KEY, new Response(JSON.stringify(await read()), { headers: { "content-type": "application/json" } }));
  } catch {
    // Nothing to hand over: the app opens as usual.
  }
  return Response.redirect(at("app/"), 303);
}
const fields = (from) => ({ title: String(from.get("title") ?? ""), text: String(from.get("text") ?? ""), url: String(from.get("url") ?? "") });

/** Cache a good response, keeping the worker alive until it's written. */
function keep(event, req, res) {
  if (res.ok && res.type === "basic") {
    const copy = res.clone();
    // Without the query: it may hold something private, and the page is the same.
    const { origin, pathname } = new URL(req.url);
    event.waitUntil(caches.open(CACHE).then((c) => c.put(origin + pathname, copy)));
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

/** The address holds a posting's title, text or link. */
const carries = (url) => ["title", "text", "url"].some((k) => url.searchParams.has(k));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== scope.origin) return;
  if (url.href.split(/[?#]/)[0] === at("app/")) {
    if (req.method === "POST") return event.respondWith(takeShare(async () => fields(await req.formData())));
    // Installs from before the share target became a POST still share in the address.
    if (req.mode === "navigate" && carries(url) && !url.hash) return event.respondWith(takeShare(async () => fields(url.searchParams)));
  }
  if (req.method !== "GET") return;

  if (req.mode === "navigate") {
    event.respondWith(
      // The page reads what's in its own address; the host doesn't need to see it.
      fetch(carries(url) ? url.origin + url.pathname : req)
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
      .then(async (hit) => hit || (VERSIONED.test(url.pathname) && (await caches.has(PREVIOUS)) && (await (await caches.open(PREVIOUS)).match(req))) || undefined)
      .then((hit) => hit || fetch(req).then((res) => keep(event, req, res))),
  );
});
