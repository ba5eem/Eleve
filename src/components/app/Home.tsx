"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApplications, useCareer, useReady } from "@/lib/store";
import { appLabel, createApplication, STEPS, stepIndex } from "@/lib/engine/application";
import { isLibraryEmpty, librarySize } from "@/lib/engine/career";
import { sampleLibrary, SAMPLE_POSTING } from "@/lib/engine/samples";
import { ImportResume } from "./ImportResume";
import { RoleForm } from "./RoleForm";
import { StatusPill, timeAgo } from "./bits";
import { toast } from "@/components/ui";

export function Home() {
  const ready = useReady();
  const router = useRouter();
  const apps = useApplications((s) => s.apps);
  const add = useApplications((s) => s.add);
  const library = useCareer((s) => s.library);
  const replaceLibrary = useCareer((s) => s.replaceLibrary);
  const note = useCareer((s) => s.migrationNote);
  const dismissNote = useCareer((s) => s.dismissNote);
  const [posting, setPosting] = useState("");
  const [canPaste, setCanPaste] = useState(false);
  useEffect(() => setCanPaste(typeof navigator !== "undefined" && !!navigator.clipboard?.readText), []);
  const [importOpen, setImportOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);

  const sorted = useMemo(() => [...apps].sort((a, b) => b.updatedAt - a.updatedAt), [apps]);
  const inProgress = sorted.find((a) => a.status === "draft" && stepIndex(a.step) < stepIndex("review"));
  const empty = isLibraryEmpty(library);
  const size = librarySize(library);
  const words = posting.trim().split(/\s+/).filter(Boolean).length;

  const start = (text = posting) => {
    const app = createApplication(text.trim());
    add(app);
    router.push(`/apply/?id=${app.id}`);
  };

  const trySample = () => {
    if (empty) {
      replaceLibrary(sampleLibrary());
      toast("Loaded a fictional sample profile (Alex Rivera). Replace it any time from Career library.");
    }
    setPosting(SAMPLE_POSTING);
  };

  if (!ready) return <p className="py-20 text-center text-sm text-muted">Loading…</p>;

  return (
    <div className="mx-auto max-w-3xl">
      {note && (
        <div className="mb-6 flex items-start justify-between gap-3 rounded-xl bg-accent-soft px-4 py-3 text-sm text-fg" role="status">
          <p>{note}</p>
          <button className="btn-icon" onClick={dismissNote} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}

      <section className="pt-6 sm:pt-12">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Found your next opportunity?</h1>
        <p className="mt-3 text-lg text-muted">Paste the job description and let&apos;s build a resume that shows why you&apos;re the right person.</p>
        <form
          className="mt-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (words >= 15) start();
          }}
        >
          <label htmlFor="posting" className="sr-only">
            Job description
          </label>
          <textarea
            id="posting"
            className="input min-h-56 rounded-xl p-4 text-base leading-relaxed shadow-sm sm:text-base"
            placeholder="Paste the full job description here: the title, what you'd do, and what they're looking for."
            value={posting}
            onChange={(e) => setPosting(e.target.value)}
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-primary btn-lg" disabled={words < 15}>
              Find my matches →
            </button>
            {!posting && canPaste && (
              <button
                type="button"
                className="btn btn-lg"
                onClick={async () => {
                  try {
                    const text = (await navigator.clipboard.readText()).trim();
                    if (text) setPosting(text);
                    else toast("Your clipboard is empty. Copy the job description first.");
                  } catch {
                    toast("Couldn't read the clipboard. Paste into the box instead.");
                  }
                }}
              >
                Paste from clipboard
              </button>
            )}
            {!posting && (
              <button type="button" className="link text-sm" onClick={trySample}>
                Try it with a sample job
              </button>
            )}
            {posting && words < 15 && <span className="text-sm text-muted">Paste the whole description so we can find what matters.</span>}
          </div>
        </form>
      </section>

      {empty ? (
        <section className="mt-10 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-semibold">Tell Elevé about your experience</h2>
          <p className="mt-1 text-sm text-muted">
            Elevé matches each job against your career history. Add it once and every application after that gets faster. You can also do this after pasting a job.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => setImportOpen(true)}>
              Import my resume
            </button>
            <button className="btn" onClick={() => setRoleOpen(true)}>
              Enter it myself
            </button>
            <button className="btn btn-ghost" onClick={trySample}>
              Explore with a sample profile
            </button>
          </div>
        </section>
      ) : (
        <p className="mt-8 text-sm text-muted">
          Your career library: {size.roles} role{size.roles === 1 ? "" : "s"}, {size.achievements} achievement{size.achievements === 1 ? "" : "s"}, {size.skills} skills.{" "}
          <Link href="/library/" className="link">
            Review or add
          </Link>
        </p>
      )}

      {inProgress && (
        <section className="mt-10">
          <h2 className="eyebrow">Pick up where you left off</h2>
          <Link href={`/apply/?id=${inProgress.id}`} className="card mt-2 flex items-center justify-between gap-3 p-4 transition hover:border-accent/50">
            <div className="min-w-0">
              <p className="truncate font-medium">{appLabel(inProgress)}</p>
              <p className="text-sm text-muted">
                Step {stepIndex(inProgress.step) + 1} of {STEPS.length}: {STEPS[stepIndex(inProgress.step)].title}
              </p>
            </div>
            <span className="btn btn-primary shrink-0">Continue</span>
          </Link>
        </section>
      )}

      {sorted.length > 0 && (
        <section className="mt-10 mb-10">
          <div className="flex items-baseline justify-between">
            <h2 className="eyebrow">Your applications</h2>
            {sorted.length > 5 && (
              <Link href="/applications/" className="link text-sm">
                See all {sorted.length}
              </Link>
            )}
          </div>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {sorted.slice(0, 5).map((a) => (
              <li key={a.id}>
                <Link href={`/apply/?id=${a.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{a.job.title || "Untitled role"}</span>
                    <span className="block truncate text-sm text-muted">
                      {[a.job.company, `updated ${timeAgo(a.updatedAt)}`].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <StatusPill status={a.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ImportResume open={importOpen} onClose={() => setImportOpen(false)} />
      {roleOpen && <RoleForm open onClose={() => setRoleOpen(false)} />}
    </div>
  );
}
