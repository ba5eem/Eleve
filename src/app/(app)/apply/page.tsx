"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** The step-by-step flow was replaced by the packet. Old links forward there. */
export default function LegacyApply() {
  const router = useRouter();
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    router.replace(id ? `/packet/?id=${encodeURIComponent(id)}` : "/app/");
  }, [router]);
  return <p className="py-20 text-center text-sm text-muted">Opening…</p>;
}
