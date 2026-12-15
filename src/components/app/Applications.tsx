"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useApplications, useReady } from "@/lib/store";
import { followUpHint, setStatus, statusSince, STATUSES, STEPS, stepIndex, type AppStatus } from "@/lib/engine/application";
import { StatusSelect, timeAgo } from "./bits";

export function ApplicationsPage() {
  const ready = useReady();
  const apps = useApplications((s) => s.apps);
  const update = useApplications((s) => s.update);
  const remove = useApplications((s) => s.remove);
  const [filter, setFilter] = useState<AppStatus | "all">("all");
  const list = useMemo(() => [...apps].filter((a) => filter === "all" || a.status === filter).sort((a, b) => b.updatedAt - a.updatedAt), [apps, filter]);
  if (!ready) return <p className="py-20 text-center text-sm text-muted">Loading…</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4 pt-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Applications</h1>
          <p className="mt-2 text-muted">Every job you&apos;ve prepared for, with its own tailored resume.</p>
        </div>
        <Link href="/app/" className="btn btn-primary">
          New application
        </Link>
      </header>
      {apps.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {[{ id: "all" as const, label: "All" }, ...STATUSES].map((s) => (
            <button key={s.id} onClick={() => setFilter(s.id)} aria-pressed={filter === s.id} className={`rounded-full px-3 py-1 text-sm ${filter === s.id ? "bg-fg text-bg" : "bg-surface-2 text-muted hover:text-fg"}`}>
              {s.label}
              {s.id !== "all" && apps.some((a) => a.status === s.id) ? ` · ${apps.filter((a) => a.status === s.id).length}` : ""}
            </button>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-muted">{apps.length ? (
            "Nothing with this status."
          ) : (
            <>
              No applications yet.{" "}
              <Link href="/app/" className="link">
                Paste a job description
              </Link>{" "}
              to start one.
            </>
          )}</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {list.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <Link href={`/packet/?id=${a.id}`} className="min-w-0 flex-1">
                <span className="block truncate font-medium hover:underline">{a.job.title || "Untitled role"}</span>
                <span className="block truncate text-sm text-muted">
                  {[a.job.company, stepIndex(a.step) < 4 ? `step ${stepIndex(a.step) + 1} of ${STEPS.length}` : a.versions.length ? `${a.versions.length} saved version${a.versions.length > 1 ? "s" : ""}` : "", `updated ${timeAgo(a.updatedAt)}`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {statusSince(a) != null && a.status !== "saved" && (
                  <span className="block text-xs text-muted">
                    {STATUSES.find((s) => s.id === a.status)?.label} {timeAgo(statusSince(a)!)}
                  </span>
                )}
                {followUpHint(a) && <span className="mt-1 block text-xs text-warn">{followUpHint(a)}</span>}
              </Link>
              <div className="flex items-center gap-2">
                <StatusSelect value={a.status} onChange={(s) => update(a.id, (x) => setStatus(x, s))} />
                <button className="btn-icon" aria-label={`Delete ${a.job.title || "application"}`} onClick={() => window.confirm("Delete this application? Your career library is not affected.") && remove(a.id)}>
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
