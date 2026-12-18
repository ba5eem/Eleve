// Read-only check of a deployed site: representative routes load, the
// security headers in staticwebapp.config.json are really served, the
// service worker is this build's (not the development stub), and unknown
// paths get the 404 page. Changes nothing.
//
//   node scripts/smoke.mjs https://example.azurestaticapps.net
import { readFileSync } from "node:fs";

const base = (process.argv[2] || "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) {
  console.error("Usage: node scripts/smoke.mjs <site URL>");
  process.exit(2);
}
const config = JSON.parse(readFileSync("public/staticwebapp.config.json", "utf8"));
const problems = [];
const check = (ok, message) => ok || problems.push(message);

async function get(path, expected = 200) {
  // A fresh deployment can take a moment to serve, and a page new in this
  // build can answer 404 until it has spread: retry briefly.
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${base}${path}`, { redirect: "manual", headers: { "cache-control": "no-cache" } });
      const body = await res.text();
      if (res.status === expected || attempt >= 6) return { res, body };
    } catch (e) {
      if (attempt >= 6) throw e;
    }
    await new Promise((r) => setTimeout(r, 10_000));
  }
}

for (const path of ["/", "/app/", "/app/library-format/", "/library/", "/next/", "/scan/", "/privacy/"]) {
  const { res, body } = await get(path);
  check(res.status === 200, `${path}: status ${res.status}`);
  check((res.headers.get("content-type") || "").includes("text/html"), `${path}: content-type ${res.headers.get("content-type")}`);
  check(body.includes("<html"), `${path}: not an HTML page`);
  for (const [name, value] of Object.entries(config.globalHeaders)) check(res.headers.get(name) === value, `${path}: header ${name} is ${JSON.stringify(res.headers.get(name))}`);
}

const sw = await get("/sw.js");
check(sw.res.status === 200, `/sw.js: status ${sw.res.status}`);
check(/^const BUILD = "[0-9a-f]{12}";$/m.test(sw.body), "/sw.js: not a built service worker (precache list missing)");
check((sw.res.headers.get("cache-control") || "").includes("no-cache"), `/sw.js: cache-control ${sw.res.headers.get("cache-control")}`);

const manifest = await get("/manifest.webmanifest");
check(manifest.res.status === 200 && (manifest.res.headers.get("content-type") || "").includes("manifest+json"), `/manifest.webmanifest: ${manifest.res.status} ${manifest.res.headers.get("content-type")}`);

const missing = await get("/no-such-page-smoke-check/", 404);
check(missing.res.status === 404, `unknown path: status ${missing.res.status}`);

if (problems.length) {
  console.error(`Smoke check failed for ${base}:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`Smoke check passed for ${base}`);
