// Bundles the shared engine (src/lib/engine + text/HTML export) into one
// JavaScript file for the native iPhone app, which runs it in JavaScriptCore.
import { build } from "esbuild";
import { statSync } from "node:fs";

const outfile = "ios/EleveKit/Sources/EleveEngine/Resources/engine.js";
await build({
  entryPoints: ["ios/engine/entry.ts"],
  bundle: true,
  format: "iife",
  globalName: "EleveEngine",
  platform: "neutral",
  target: "es2022",
  minify: true,
  legalComments: "none",
  outfile,
});
console.log(`${outfile} (${(statSync(outfile).size / 1024).toFixed(0)} KB)`);
