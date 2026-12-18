"use client";

import { useEffect } from "react";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/**
 * An old address that now lives elsewhere. The site is static, so the move
 * happens in the browser; the hash (where a posting or a share travels) and,
 * with `keep`, the query come along.
 * - `to`: where to go, e.g. "/app/".
 * - `open`: forward `?id=` as `?open=`, so the app opens that opportunity.
 */
export function Redirect({ to, keep = false, open = false, hash }: { to: string; keep?: boolean; open?: boolean; hash?: string }) {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const id = q.get("id");
    const search = open ? (id ? `?open=${encodeURIComponent(id)}` : "") : keep ? location.search : "";
    location.replace(`${BASE_PATH}${to}${search}${hash ?? location.hash}`);
  }, [to, keep, open, hash]);
  return (
    <p style={{ padding: "5rem 1rem", textAlign: "center", fontFamily: "system-ui, sans-serif", color: "#6b7280" }}>
      Opening Elevé… <a href={`${BASE_PATH}${to}`}>Continue</a>
    </p>
  );
}
