// After `next build`: write the offline precache list and a build id into
// out/sw.js, so an installed app has every page and asset of this build.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
const SKIP = new Set(["sw.js", "staticwebapp.config.json", "robots.txt", "og.png"]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const files = walk(OUT)
  .map((p) => relative(OUT, p).split(sep).join("/"))
  .filter((p) => !SKIP.has(p) && !p.startsWith("_not-found/") && !p.startsWith("404/"))
  .sort();

const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(join(OUT, f)));
const build = hash.digest("hex").slice(0, 12);

// Pages are cached under their directory URL ("library/"), which is what a
// navigation asks for with trailing slashes on.
const urls = files.map((f) => (f === "index.html" ? "./" : f.endsWith("/index.html") ? f.slice(0, -"index.html".length) : f));

const template = readFileSync(join(OUT, "sw.js"), "utf8");
const sw = template.replace(/^const BUILD = .*$/m, `const BUILD = ${JSON.stringify(build)};`).replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(urls)};`);
if (sw === template) throw new Error("out/sw.js has no BUILD/PRECACHE lines to fill in");
writeFileSync(join(OUT, "sw.js"), sw);
console.log(`out/sw.js: build ${build}, ${urls.length} files precached`);
