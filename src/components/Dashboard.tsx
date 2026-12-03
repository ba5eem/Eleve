"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useHydrated, useResumes } from "@/lib/store";
import { useLibrary } from "@/lib/library";
import { analyzeResume } from "@/lib/ats";
import { saveBlob } from "@/lib/export";
import type { Resume } from "@/lib/types";
import { DownloadMenu } from "./ExportMenus";
import { ScoreBadge, toast } from "./ui";

function timeAgo(ts: number) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(ts).toLocaleDateString();
}

export function Dashboard() {
  const hydrated = useHydrated();
  const router = useRouter();
  const { resumes, create, duplicate, remove, importMany, seedIfEmpty } = useResumes();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (hydrated) seedIfEmpty();
  }, [hydrated, seedIfEmpty]);

  const sorted = useMemo(() => [...resumes].sort((a, b) => b.updatedAt - a.updatedAt), [resumes]);
  const scores = useMemo(() => new Map(resumes.map((r) => [r.id, analyzeResume(r)])), [resumes]);

  const open = (id: string | null) => id && router.push(`/edit/?id=${id}`);

  const onImport = async (files: FileList | null) => {
    if (!files?.length) return;
    let count = 0;
    for (const f of Array.from(files)) {
      try {
        const data = JSON.parse(await f.text());
        if (Array.isArray(data?.library)) {
          const n = useLibrary.getState().importMany(data.library);
          if (n) toast(`Imported ${n} library item${n > 1 ? "s" : ""}`);
        }
        if (Array.isArray(data) || Array.isArray(data?.resumes) || data?.basics) {
          count += importMany(Array.isArray(data) ? data : data.resumes ?? [data]);
        }
      } catch {
        toast(`Could not read ${f.name}`);
      }
    }
    if (count) toast(`Imported ${count} version${count > 1 ? "s" : ""}`);
    if (fileRef.current) fileRef.current.value = "";
  };

  const backup = () => {
    saveBlob(
      new Blob([JSON.stringify({ app: "eleve", exportedAt: new Date().toISOString(), resumes, library: useLibrary.getState().snippets }, null, 2)], {
        type: "application/json",
      }),
      `eleve-backup-${new Date().toISOString().slice(0, 10)}.json`,
    );
  };

  if (!hydrated) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Your resume versions</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Keep a master resume, then make a tailored copy for each job. Paste the posting, drag in missing keywords, check the
            ATS score, and download.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept="application/json,.json" multiple hidden onChange={(e) => onImport(e.target.files)} />
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Import JSON
          </button>
          <Link href="/library/" className="btn">
            Content library
          </Link>
          <button className="btn" onClick={backup} title="Download all versions and your content library as one JSON file">
            Back up all
          </button>
          <button className="btn btn-primary" onClick={() => open(create())}>
            + New resume
          </button>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((r) => (
          <VersionCard
            key={r.id}
            resume={r}
            score={scores.get(r.id)!.score}
            keywordScore={scores.get(r.id)!.match?.score}
            parent={resumes.find((p) => p.id === r.parentId)}
            onDuplicate={() => open(duplicate(r.id))}
            onDelete={() => {
              if (confirm(`Delete "${r.label}"? This cannot be undone.`)) remove(r.id);
            }}
          />
        ))}
      </div>
      {!sorted.length && <p className="text-sm text-muted">No resumes yet. Create one or import a JSON backup.</p>}
    </div>
  );
}

function VersionCard({
  resume: r,
  score,
  keywordScore,
  parent,
  onDuplicate,
  onDelete,
}: {
  resume: Resume;
  score: number;
  keywordScore?: number;
  parent?: Resume;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <Link href={`/edit/?id=${r.id}`} className="min-w-0">
          <h2 className="truncate font-semibold hover:text-accent">{r.label}</h2>
          <p className="truncate text-sm text-muted">
            {r.job.title || r.job.company ? [r.job.title, r.job.company].filter(Boolean).join(" @ ") : "No target job yet"}
          </p>
        </Link>
        <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted">
          <span className="flex items-center gap-1">
            ATS <ScoreBadge score={score} />
          </span>
          {keywordScore !== undefined && (
            <span className="flex items-center gap-1">
              Match <ScoreBadge score={keywordScore} />
            </span>
          )}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        Edited {timeAgo(r.updatedAt)}
        {parent && <> · from “{parent.label}”</>}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <Link href={`/edit/?id=${r.id}`} className="btn">
          Edit
        </Link>
        <button className="btn" onClick={onDuplicate} title="Copy this version to tailor it for another job">
          Duplicate
        </button>
        <button className="btn btn-ghost text-bad" onClick={onDelete}>
          Delete
        </button>
        <div className="ml-auto">
          <DownloadMenu resume={r} compact />
        </div>
      </div>
    </div>
  );
}
