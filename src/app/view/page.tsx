"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Resume } from "@/lib/types";
import { decodeResume } from "@/lib/share";
import { useResumes } from "@/lib/store";
import { ResumePreview } from "@/components/ResumePreview";
import { DownloadMenu } from "@/components/ExportMenus";

/** Read-only page for share links: the resume is decoded from the URL fragment. */
export default function ViewPage() {
  const router = useRouter();
  const add = useResumes((s) => s.add);
  const [state, setState] = useState<{ resume: Resume | null; ready: boolean }>({ resume: null, ready: false });

  useEffect(() => {
    const read = () => {
      const encoded = new URLSearchParams(window.location.hash.slice(1)).get("r");
      setState({ resume: encoded ? decodeResume(encoded) : null, ready: true });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (!state.ready) return <p className="text-sm text-muted">Loading…</p>;
  if (!state.resume) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="font-medium">This share link is empty or damaged.</p>
        <p className="mt-1 text-sm text-muted">Ask the sender for a new link.</p>
      </div>
    );
  }
  const r = state.resume;
  return (
    <div className="space-y-4">
      <div className="mx-auto flex max-w-[816px] flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm text-muted">Shared resume</p>
        <div className="flex gap-2">
          <button className="btn" onClick={() => window.print()}>
            Print
          </button>
          <button
            className="btn"
            onClick={() => {
              const now = Date.now();
              const copy = { ...r, label: `${r.basics.name || "Shared"} (shared)`, createdAt: now, updatedAt: now };
              add(copy);
              router.push(`/edit/?id=${copy.id}`);
            }}
            title="Save a copy into your own browser to edit"
          >
            Save a copy
          </button>
          <DownloadMenu resume={r} />
        </div>
      </div>
      <ResumePreview resume={r} id="print-root" />
    </div>
  );
}
