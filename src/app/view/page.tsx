"use client";

import { useEffect, useState } from "react";
import type { Resume } from "@/lib/types";
import { decodeResume } from "@/lib/share";
import { useCareer, useReady } from "@/app-state/store";
import { settle } from "@/lib/idb-storage";
import { libraryFromResume } from "@/lib/engine/import";
import { mergeLibraries } from "@/lib/engine/career";
import { ResumePreview } from "@/components/ResumePreview";
import { DownloadMenu } from "@/components/ExportMenus";

/** Read-only page for share links: the resume is decoded from the URL fragment. */
export default function ViewPage() {
  const setLibrary = useCareer((s) => s.setLibrary);
  const ready = useReady();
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
            disabled={!ready}
            onClick={async () => {
              if (!window.confirm("Add this resume's roles, achievements and skills to your career library on this device?")) return;
              setLibrary((lib) => mergeLibraries(lib, libraryFromResume(r, "import")).library);
              await settle();
              location.assign(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/app/#library`);
            }}
            title="Add this resume's content to your own career library"
          >
            Add to my library
          </button>
          <DownloadMenu resume={r} />
        </div>
      </div>
      <ResumePreview resume={r} id="print-root" />
    </div>
  );
}
