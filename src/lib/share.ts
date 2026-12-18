import { decompressFromEncodedURIComponent } from "lz-string";
import type { Resume } from "./types";
import { normalizeResume } from "./resume";

/**
 * Share links (made by earlier versions of Elevé) carry the whole resume
 * compressed in the URL fragment (after "#"), which browsers never send to
 * the server. /view/ still opens them.
 */
export function decodeResume(encoded: string): Resume | null {
  try {
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    return normalizeResume(JSON.parse(json));
  } catch {
    return null;
  }
}
