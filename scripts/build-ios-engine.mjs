// Bundles the shared engine (src/lib/engine + text/HTML export) into one
// JavaScript file for the native iPhone app, which runs it in JavaScriptCore,
// and the Word exporter into a second file loaded only when it's needed.
import { build } from "esbuild";
import { statSync } from "node:fs";

const dir = "ios/EleveKit/Sources/EleveEngine/Resources";
const bundles = [
  { entry: "ios/engine/entry.ts", globalName: "EleveEngine", outfile: `${dir}/engine.js` },
  { entry: "ios/engine/docx-entry.ts", globalName: "EleveDocx", outfile: `${dir}/docx.js` },
];
for (const b of bundles) {
  await build({
    entryPoints: [b.entry],
    bundle: true,
    format: "iife",
    globalName: b.globalName,
    platform: "neutral",
    mainFields: ["module", "main"],
    target: "es2022",
    minify: true,
    legalComments: "none",
    outfile: b.outfile,
  });
  console.log(`${b.outfile} (${(statSync(b.outfile).size / 1024).toFixed(0)} KB)`);
}
