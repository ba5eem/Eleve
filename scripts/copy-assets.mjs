// Copies browser assets from node_modules into public/ so the static site can
// load them:
// - the pdf.js worker (the ATS scanner and resume import read PDFs with it)
// - DejaVu Sans, regular and bold, used by the PDF export for text outside
//   the standard PDF font (Polish, Czech, Turkish, Greek, Cyrillic, ...), and
//   the list of characters both weights can draw. DejaVu fonts are free to
//   redistribute (Bitstream Vera license, changes public domain); the license
//   is copied alongside.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const FONTS = "node_modules/dejavu-fonts-ttf";
const pdfVersion = JSON.parse(readFileSync("node_modules/pdfjs-dist/package.json", "utf8")).version;
const fontVersion = JSON.parse(readFileSync(`${FONTS}/package.json`, "utf8")).version;
const fontDir = `public/fonts/${fontVersion}`;
mkdirSync(fontDir, { recursive: true });
copyFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", `public/pdf.worker.${pdfVersion}.min.mjs`);

copyFileSync(`${FONTS}/ttf/DejaVuSans.ttf`, `${fontDir}/DejaVuSans.ttf`);
copyFileSync(`${FONTS}/ttf/DejaVuSans-Bold.ttf`, `${fontDir}/DejaVuSans-Bold.ttf`);
copyFileSync(`${FONTS}/LICENSE`, `${fontDir}/DejaVu-LICENSE.txt`);

/** Code points a TrueType font maps to a glyph (cmap formats 4 and 12). */
function covered(path) {
  const b = readFileSync(path);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let cmap = 0;
  for (let i = 0; i < v.getUint16(4); i++) if (b.toString("latin1", 12 + i * 16, 16 + i * 16) === "cmap") cmap = v.getUint32(12 + i * 16 + 8);
  const out = new Set();
  for (let i = 0; i < v.getUint16(cmap + 2); i++) {
    const off = cmap + v.getUint32(cmap + 8 + i * 8);
    const format = v.getUint16(off);
    if (format === 4) {
      const segs = v.getUint16(off + 6) / 2;
      const ends = off + 14, starts = ends + segs * 2 + 2, deltas = starts + segs * 2, ranges = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = v.getUint16(ends + s * 2), start = v.getUint16(starts + s * 2), delta = v.getInt16(deltas + s * 2), ro = v.getUint16(ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph = ro === 0 ? (c + delta) & 0xffff : v.getUint16(ranges + s * 2 + ro + (c - start) * 2);
          if (ro !== 0 && glyph) glyph = (glyph + delta) & 0xffff;
          if (glyph) out.add(c);
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < v.getUint32(off + 12); g++) for (let c = v.getUint32(off + 16 + g * 12); c <= v.getUint32(off + 20 + g * 12); c++) out.add(c);
    }
  }
  return out;
}

const regular = covered(`${fontDir}/DejaVuSans.ttf`);
const bold = covered(`${fontDir}/DejaVuSans-Bold.ttf`);
const both = [...regular].filter((c) => bold.has(c)).sort((a, b) => a - b);
// Compact [start, end] ranges.
const ranges = [];
for (const c of both) {
  const last = ranges[ranges.length - 1];
  if (last && last[1] === c - 1) last[1] = c;
  else ranges.push([c, c]);
}
writeFileSync(`${fontDir}/dejavu-coverage.json`, JSON.stringify(ranges));


// A standalone worker keeps the document parser off the UI thread in static
// exports, where a framework-managed worker bootstrap may be unavailable.
await build({
  entryPoints: ["src/lib/docx-reader.worker.ts"],
  bundle: true,
  platform: "browser",
  target: "es2022",
  minify: true,
  outfile: "public/docx-reader.js",
});

// The one-shot generator runs in its own worker for the same reason.
await build({
  entryPoints: ["src/lib/generate.worker.ts"],
  bundle: true,
  platform: "browser",
  target: "es2022",
  minify: true,
  outfile: "public/generate-worker.js",
});
