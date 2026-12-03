"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useHydrated, useResumes } from "@/lib/store";
import { analyzeResume } from "@/lib/ats";
import { extractKeywords } from "@/lib/keywords";
import type { Resume } from "@/lib/types";
import { ResumeForm } from "./ResumeForm";
import { MatchPanel } from "./MatchPanel";
import { AtsPanel } from "./AtsPanel";
import { LibraryPanel } from "./LibraryPanel";
import { ResumePreview } from "./ResumePreview";
import { DownloadMenu, ShareMenu } from "./ExportMenus";
import { TailorDialog } from "./TailorDialog";
import { ScoreBadge, toast } from "./ui";

type Tab = "match" | "library" | "ats" | "preview";

export function Editor() {
  const id = useSearchParams().get("id");
  const hydrated = useHydrated();
  const resume = useResumes((s) => s.resumes.find((r) => r.id === id));
  if (!hydrated) return <p className="text-sm text-muted">Loading…</p>;
  if (!resume) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="font-medium">Resume not found</p>
        <p className="mt-1 text-sm text-muted">It may have been deleted, or it was created in another browser.</p>
        <Link href="/app/" className="btn mt-4">
          Back to all versions
        </Link>
      </div>
    );
  }
  return <EditorInner resume={resume} />;
}

function EditorInner({ resume }: { resume: Resume }) {
  const router = useRouter();
  const updateStore = useResumes((s) => s.update);
  const add = useResumes((s) => s.add);
  const replace = useResumes((s) => s.replace);
  const versions = useResumes((s) => s.resumes);
  const [tab, setTab] = useState<Tab>("match");
  const [tailorOpen, setTailorOpen] = useState(false);

  const update = useCallback((fn: (d: Resume) => void) => updateStore(resume.id, fn), [updateStore, resume.id]);

  // Analysis runs on a deferred copy so typing never feels laggy.
  const deferred = useDeferredValue(resume);
  const report = useMemo(() => analyzeResume(deferred), [deferred]);
  const keywords = useMemo(() => extractKeywords(deferred.job.posting, deferred.job.ignored), [deferred.job.posting, deferred.job.ignored]);

  const tabs: { id: Tab; label: React.ReactNode }[] = [
    { id: "match", label: <><span className="sm:hidden">Match</span><span className="hidden sm:inline">Job match</span> {report.match && <ScoreBadge score={report.match.score} />}</> },
    { id: "library", label: "Library" },
    { id: "ats", label: <>ATS<span className="hidden sm:inline"> check</span> <ScoreBadge score={report.score} /></> },
    { id: "preview", label: "Preview" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/app/" className="btn btn-ghost px-2" aria-label="All versions">
          ←
        </Link>
        <input
          className="input min-w-0 flex-1 text-base font-semibold sm:max-w-sm sm:flex-none"
          value={resume.label}
          onChange={(e) => update((d) => void (d.label = e.target.value))}
          aria-label="Version name"
        />
        <select
          className="input hidden w-auto text-sm sm:block"
          value={resume.id}
          onChange={(e) => router.push(`/edit/?id=${e.target.value}`)}
          aria-label="Switch version"
        >
          {versions.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:ml-auto sm:w-auto">
          <button
            className="btn"
            onClick={() => {
              const newId = useResumes.getState().duplicate(resume.id);
              if (newId) router.push(`/edit/?id=${newId}`);
              toast("Duplicated");
            }}
          >
            Duplicate
          </button>
          <ShareMenu resume={resume} />
          <DownloadMenu resume={resume} />
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="order-2 lg:order-1">
          <ResumeForm resume={resume} update={update} keywords={keywords} />
        </div>
        <aside className="order-1 lg:sticky lg:top-20 lg:order-2 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
          <div className="sticky top-0 z-10 mb-3 flex gap-1 rounded-xl border border-line bg-surface p-1" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 sm:px-3 text-sm font-medium transition ${
                  tab === t.id ? "bg-accent-soft text-accent" : "text-muted hover:text-fg"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === "match" && <MatchPanel resume={resume} update={update} match={report.match} onTailor={() => setTailorOpen(true)} />}
          {tab === "library" && <LibraryPanel resume={resume} update={update} keywords={keywords} />}
          {tab === "ats" && <AtsPanel report={report} hasPosting={!!resume.job.posting.trim()} />}
          {tab === "preview" && (
            <div className="space-y-2">
              <div className="flex justify-end">
                <button className="btn" onClick={() => window.print()}>
                  Print / Save as PDF
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-line bg-neutral-200 p-3 dark:bg-neutral-800">
                <ResumePreview resume={resume} id="print-root" />
              </div>
            </div>
          )}
        </aside>
      </div>

      {tailorOpen && (
      <TailorDialog
        open
        onClose={() => setTailorOpen(false)}
        resume={resume}
        match={report.match}
        onApply={(result, asNew) => {
          setTailorOpen(false);
          if (asNew) {
            add(result);
            router.push(`/edit/?id=${result.id}`);
            toast("Created a tailored version");
          } else {
            replace(result);
            toast("Resume tailored");
          }
        }}
      />
      )}
    </div>
  );
}
