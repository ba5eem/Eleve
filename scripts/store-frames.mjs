// App Store screenshots: puts each raw simulator screenshot (from the
// StoreShots UI test, via the iOS App Store screenshots workflow) in a frame
// under a headline, at exactly the size App Store Connect asks for.
//
//   node scripts/store-frames.mjs <raw-dir> <size> <out-dir>
//
// <raw-dir> is an exported xcresult attachments folder (with manifest.json) or
// a folder of PNGs named like the shots below. <size> is iphone-6.9
// (1320 x 2868) or ipad-13 (2048 x 2732). Colours are Night Shift's
// (src/ui/tokens.css) and the type is Instrument Sans, as in the app.
import { createRequire } from "node:module";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";

// Playwright is installed globally, as for the browser tests (tests/e2e).
const { chromium } = createRequire(import.meta.url)("playwright");

const [rawDir, size, outDir] = process.argv.slice(2);
const SIZES = {
  "iphone-6.9": { width: 1320, height: 2868, shotWidth: 1010, radius: 120, headline: 112, sub: 46, top: 190 },
  "ipad-13": { width: 2048, height: 2732, shotWidth: 1500, radius: 64, headline: 120, sub: 50, top: 170 },
};
const SHOTS = [
  { name: "1-opportunity", lines: ["Paste a job.", "See where you fit."], sub: "Every ask in the posting, matched to your own experience." },
  { name: "2-resume", lines: ["Scan it like an ATS", "before you apply."], sub: "A score, notes on the lines that need work, and the checks to fix." },
  { name: "3-letter", lines: ["A cover letter", "for every job."], sub: "Written from your library, ready to edit on the page." },
  { name: "4-library", lines: ["Write it once.", "Use it everywhere."], sub: "Import your resume from PDF or Word. It stays on your phone." },
  { name: "5-opportunities", lines: ["Every job you read,", "saved with its scores."], sub: "Come back to any of them. Remove what you don't need." },
  { name: "6-themes", lines: ["Seven themes,", "light and dark."], sub: "Your resume and cover letter always print on white." },
];

const spec = SIZES[size];
if (!rawDir || !spec || !outDir) {
  console.error("Usage: node scripts/store-frames.mjs <raw-dir> <iphone-6.9|ipad-13> <out-dir>");
  process.exit(1);
}

/** Map each shot name to its PNG: through manifest.json when xcresulttool exported it. */
async function findShots() {
  const files = {};
  const manifest = await readFile(join(rawDir, "manifest.json"), "utf8").then(JSON.parse).catch(() => null);
  if (manifest) {
    for (const test of manifest) {
      for (const a of test.attachments ?? []) {
        const name = (a.suggestedHumanReadableName ?? "").replace(/_\d+_[0-9A-F-]+\.png$/i, "").replace(/\.png$/i, "");
        files[name] = join(rawDir, a.exportedFileName);
      }
    }
  } else {
    for (const f of await readdir(rawDir)) if (f.endsWith(".png")) files[f.replace(/\.png$/, "")] = join(rawDir, f);
  }
  return files;
}

const font = await readFile(resolve("node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2"));
const fontURL = `data:font/woff2;base64,${font.toString("base64")}`;

function page(shot, png) {
  const s = spec;
  const bezel = Math.round(s.shotWidth * 0.018);
  return `<!doctype html><html><head><style>
  @font-face { font-family: Instrument; src: url(${fontURL}) format("woff2"); font-weight: 400 700; }
  * { margin: 0; box-sizing: border-box; }
  html, body { width: ${s.width}px; height: ${s.height}px; overflow: hidden; }
  body {
    font-family: Instrument, sans-serif; color: #e7ecf2; text-align: center;
    background:
      radial-gradient(ellipse 70% 38% at 50% 8%, rgba(90,169,255,.26), transparent 70%),
      radial-gradient(ellipse 60% 40% at 100% 70%, rgba(111,224,196,.10), transparent 70%),
      radial-gradient(ellipse 60% 40% at 0% 95%, rgba(90,169,255,.12), transparent 70%),
      #0b121c;
  }
  .streak { position: absolute; width: 140%; height: 2px; left: -20%; background: linear-gradient(90deg, transparent, rgba(90,169,255,.35), transparent); transform-origin: center; }
  h1 { padding-top: ${s.top}px; font-size: ${s.headline}px; font-weight: 700; line-height: 1.06; letter-spacing: -0.025em; }
  h1 span { display: block; }
  h1 span + span { color: #5aa9ff; }
  p { margin: ${Math.round(s.sub * 0.8)}px auto 0; max-width: ${Math.round(s.width * 0.8)}px; font-size: ${s.sub}px; line-height: 1.35; color: #8e9bad; }
  .device {
    position: absolute; left: 50%; transform: translateX(-50%);
    top: ${s.top + s.headline * 2.2 + s.sub * 3.6}px;
    width: ${s.shotWidth + bezel * 2}px; padding: ${bezel}px;
    background: #05090f; border-radius: ${s.radius + bezel}px;
    border: 3px solid #263447;
    box-shadow: 0 0 0 1px rgba(90,169,255,.12), 0 40px 120px rgba(0,0,0,.55), 0 0 160px rgba(90,169,255,.18);
  }
  .device img { display: block; width: ${s.shotWidth}px; border-radius: ${s.radius}px; }
</style></head><body>
  <div class="streak" style="top:${Math.round(s.height * 0.3)}px; transform: rotate(-24deg)"></div>
  <div class="streak" style="top:${Math.round(s.height * 0.62)}px; transform: rotate(-24deg); opacity:.6"></div>
  <h1><span>${shot.lines[0]}</span><span>${shot.lines[1]}</span></h1>
  <p>${shot.sub}</p>
  <div class="device"><img src="data:image/png;base64,${png.toString("base64")}"></div>
</body></html>`;
}

const files = await findShots();
await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
for (const shot of SHOTS) {
  const file = files[shot.name];
  if (!file) {
    console.error(`Missing ${shot.name} in ${rawDir} (have: ${Object.keys(files).join(", ")})`);
    continue;
  }
  await tab.setContent(page(shot, await readFile(file)), { waitUntil: "load" });
  await tab.evaluate(() => document.fonts.ready);
  const out = join(outDir, `${shot.name}.png`);
  await tab.screenshot({ path: out, clip: { x: 0, y: 0, width: spec.width, height: spec.height } });
  console.log(`${out} (${spec.width} x ${spec.height})`);
}
await browser.close();
