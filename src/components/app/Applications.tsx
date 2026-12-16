"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { takeSnapshot } from "@/lib/snapshots";
import { useApplications, useReady } from "@/lib/store";
import { appLabel, followUpHint, setStatus, STATUSES, type AppStatus, type Application } from "@/lib/engine/application";
import { ACTIVE, CLOSED, groupByStatus, needsFollowUp, summary, viaLabel } from "@/lib/engine/history";
import { shortDate, STATUS_DOT, StatusSelect, timeAgo } from "./bits";

export function ApplicationsPage() {
  const ready = useReady();
  const apps = useApplications((s) => s.apps);
  const [filter, setFilter] = useState<AppStatus | "all">("all");
  const [query, setQuery] = useState("");
  const columns = useMemo(() => groupByStatus(apps, query), [apps, query]);
  const due = useMemo(() => needsFollowUp(apps), [apps]);
  if (!ready) return <p className="py-20 text-center text-sm text-muted">Loading…</p>;

  const count = summary(apps);
  const hits = columns.reduce((n, c) => n + c.apps.length, 0);
  const closed = columns.filter((c) => CLOSED.includes(c.status)).flatMap((c) => c.apps).sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="space-y-5 pb-16">
      <header className="tile tint-rise flex flex-wrap items-end justify-between gap-4 bg-sand p-5 sm:p-8">
        <div className="min-w-0">
          <h1 className="display text-[40px] leading-none sm:text-[56px]">Applications</h1>
          <p className="mt-3 max-w-xl text-muted">Every job you&apos;ve saved or sent, with the exact resume and letter that went out.</p>
          {apps.length > 0 && (
            <p className="label-quiet mt-2">
              {count.active} active{count.closed ? ` · ${count.closed} closed` : ""}
            </p>
          )}
        </div>
        <Link href="/app/" className="btn btn-primary">
          New application
        </Link>
      </header>

      {apps.length === 0 ? (
        <p className="tile bg-wash px-5 py-12 text-center text-muted">
          No applications yet.{" "}
          <Link href="/app/" className="link">
            Paste a job description
          </Link>{" "}
          to start one. When you send a packet, save it and it shows up here.
        </p>
      ) : (
        <>
          {due.length > 0 && (
            <section aria-labelledby="follow-up-title" className="tile bg-st-send p-5 sm:p-6">
              <h2 id="follow-up-title" className="display text-[24px] leading-none">
                Worth a follow-up
              </h2>
              <ul className="mt-3 space-y-2">
                {due.map(({ app, hint }) => (
                  <li key={app.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
                    <Link href={`/packet/?id=${app.id}`} className="font-semibold hover:underline">
                      {appLabel(app)}
                    </Link>
                    <span className="text-muted">{hint}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <label className="min-w-0 flex-1 basis-56">
              <span className="sr-only">Search applications</span>
              <input type="search" className="input" placeholder="Search title, company, notes" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
              {[{ id: "all" as const, label: "All" }, ...STATUSES].map((s) => {
                const n = s.id === "all" ? hits : columns.find((c) => c.status === s.id)!.apps.length;
                return (
                  <button
                    key={s.id}
                    onClick={() => setFilter(s.id)}
                    aria-pressed={filter === s.id}
                    className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${filter === s.id ? "bg-fg text-bg" : "bg-wash text-muted hover:text-fg"}`}
                  >
                    {s.label}
                    {n > 0 && <span className="ml-1 tabular-nums opacity-70">{n}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {hits === 0 ? (
            <p className="tile bg-wash px-5 py-10 text-center text-muted">Nothing matches &ldquo;{query.trim()}&rdquo;.</p>
          ) : filter === "all" ? (
            <>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {columns
                  .filter((c) => ACTIVE.includes(c.status))
                  .map((c) => (
                    <Column key={c.status} status={c.status} label={c.label} apps={c.apps} />
                  ))}
              </div>
              {closed.length > 0 && <Column status="rejected" label="Closed" apps={closed} wide />}
            </>
          ) : (
            (() => {
              const c = columns.find((x) => x.status === filter)!;
              return c.apps.length ? (
                <Column status={c.status} label={c.label} apps={c.apps} wide />
              ) : (
                <p className="tile bg-wash px-5 py-10 text-center text-muted">Nothing with this status{query.trim() ? " matches your search" : ""}.</p>
              );
            })()
          )}
        </>
      )}
    </div>
  );
}

function Column({ status, label, apps, wide = false }: { status: AppStatus; label: string; apps: Application[]; wide?: boolean }) {
  const id = `col-${label.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="tile min-w-0 bg-wash p-3 sm:p-4">
      <h2 id={id} className="flex items-center gap-2 px-1 pb-3 text-sm font-semibold">
        {label !== "Closed" && <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[status]}`} />}
        {label}
        <span className="tabular-nums text-muted">{apps.length}</span>
      </h2>
      {apps.length === 0 ? (
        <p className="px-1 pb-2 text-sm text-muted">None yet.</p>
      ) : (
        <ul className={wide ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3" : "space-y-3"}>
          {apps.map((a) => (
            <Card key={a.id} app={a} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Card({ app }: { app: Application }) {
  const update = useApplications((s) => s.update);
  const remove = useApplications((s) => s.remove);
  const hint = followUpHint(app);
  const label = appLabel(app);
  return (
    <li className="rounded-[16px] bg-st-resume p-4 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
      <div className="flex items-start gap-3">
        <Link href={`/packet/?id=${app.id}`} className="min-w-0 flex-1">
          <span className="block font-semibold break-words hover:underline">{app.job.title || "Untitled role"}</span>
          {app.job.company && <span className="block truncate text-sm text-muted">{app.job.company}</span>}
        </Link>
        {app.sent && (
          <span className="shrink-0 text-right" title="Fit when sent">
            <span className="display block text-[28px] leading-none tabular-nums">{app.sent.alignment}</span>
            <span className="label-quiet text-[11px]">fit</span>
          </span>
        )}
      </div>
      <p className="mt-2 text-[13px] text-muted">
        {app.sent ? `${viaLabel(app.sent.via).replace(/^./, (c) => c.toUpperCase())} · ${shortDate(app.sent.at)}` : `Not sent yet · updated ${timeAgo(app.updatedAt)}`}
      </p>
      {app.notes?.trim() && <p className="mt-1.5 line-clamp-2 text-[13px] break-words">{app.notes.trim()}</p>}
      {hint && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-st-send px-2.5 py-0.5 text-[12px] font-semibold" title={hint}>
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-tangerine" />
          Time to follow up
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <StatusSelect value={app.status} label={`Status of ${label}`} className="py-1.5 text-sm" onChange={(s) => update(app.id, (x) => setStatus(x, s))} />
        <button
          className="btn-icon"
          aria-label={`Delete ${label}`}
          onClick={async () => {
            if (!window.confirm(`Delete ${label}? The packet you sent is removed from this browser. Your library is not affected.`)) return;
            await takeSnapshot("bulk-delete");
            remove(app.id);
          }}
        >
          ✕
        </button>
      </div>
    </li>
  );
}
