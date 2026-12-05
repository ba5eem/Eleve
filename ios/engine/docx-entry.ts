/**
 * The Word exporter as its own JavaScript file, loaded only when someone
 * exports a .docx (it is three times the size of the engine). Swift calls
 * `EleveDocx.toDocx(resumeJson)` and gets a Promise of base64.
 *
 * Built by `npm run ios:engine` (scripts/build-ios-engine.mjs).
 */
import "./polyfills.ts";
import { toDocxBase64 } from "../../src/lib/export/docx.ts";
import type { Resume } from "../../src/lib/types.ts";

export function toDocx(resumeJson: string): Promise<string> {
  return toDocxBase64(JSON.parse(resumeJson) as Resume);
}
