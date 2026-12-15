"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Links from Elevé version 1 pointed at /edit/?id=… . Tailored versions were
 * migrated into applications with the same id, so forward there.
 */
export default function LegacyEdit() {
  const router = useRouter();
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    router.replace(id ? `/packet/?id=${encodeURIComponent(id)}` : "/app/");
  }, [router]);
  return <p className="py-20 text-center text-sm text-muted">Opening…</p>;
}
