import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import type { Resume } from "./types";
import { normalizeResume } from "./resume";

/**
 * Share links carry the whole resume compressed in the URL fragment
 * (after "#"), which browsers never send to the server. No backend needed,
 * and the host never sees the content.
 */
export function encodeResume(r: Resume, includeJob = false): string {
  const { id: _id, createdAt: _c, updatedAt: _u, parentId: _p, ...rest } = r;
  const payload = includeJob ? rest : { ...rest, job: { ...rest.job, posting: "", ignored: [] } };
  return compressToEncodedURIComponent(JSON.stringify(payload));
}

export function decodeResume(encoded: string): Resume | null {
  try {
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    return normalizeResume(JSON.parse(json));
  } catch {
    return null;
  }
}

export function shareUrl(r: Resume, basePath = ""): string {
  return `${window.location.origin}${basePath}/view/#r=${encodeResume(r)}`;
}
