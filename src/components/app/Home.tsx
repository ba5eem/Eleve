"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApplications, useCareer, useReady } from "@/lib/store";
import { createApplication, STEPS, stepIndex, type Application } from "@/lib/engine/application";
import { isLibraryEmpty, librarySize } from "@/lib/engine/career";
import { downloadBackup, useLastBackup } from "@/lib/backup-file";
import { ImportResume } from "./ImportResume";
import { RoleForm } from "./RoleForm";
import { StatusPill, timeAgo } from "./bits";
import { toast } from "@/components/ui";

/** A posting shorter than this is almost certainly not the whole description. */
const MIN_WORDS = 15;
/** Unsent posting text, kept for this tab so a refresh or a detour doesn't lose it. */
const UNSENT_KEY = "eleve-unsent-posting";

const sameText = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/** "step 2 of 5", or the number of saved versions once the resume is built. */
function progressLabel(a: Application): string {
  const i = stepIndex(a.step);
  if (i < STEPS.length - 1) return `step ${i + 1} of ${STEPS.length}`;
  return a.versions.length ? `${a.versions.length} saved version${a.versions.length > 1 ? "s" : ""}` : `step ${i + 1} of ${STEPS.length}`;
}

export function Home() {
  const ready = useReady();
  const router = useRouter();
  const apps = useApplications((s) => s.apps);
  const add = useApplications((s) => s.add);
  const remove = useApplications((s) => s.remove);
  const library = useCareer((s) => s.library);
  const note = useCareer((s) => s.migrationNote);
  const dismissNote = useCareer((s) => s.dismissNote);
  const lastBackup = useLastBackup();
  const field = useRef<HTMLTextAreaElement>(null);

  const [posting, setPostingState] = useState("");
  const setPosting = (text: string) => {
    setPostingState(text);
    setTooShort(false);
    setDuplicate(null);
    try {
      if (text) sessionStorage.setItem(UNSENT_KEY, text);
      else sessionStorage.removeItem(UNSENT_KEY);
    } catch {
      // Storage blocked: the text just won't survive a refresh.
    }
  };
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(UNSENT_KEY);
      if (saved) setPostingState(saved);
    } catch {
      // Nothing to restore.
    }
  }, []);

  const [canPaste, setCanPaste] = useState(false);
  const [shortcut, setShortcut] = useState("Ctrl+Enter");
  useEffect(() => {
    setCanPaste(typeof navigator !== "undefined" && !!navigator.clipboard?.readText);
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut("⌘ Return");
  }, []);
  const [tooShort, setTooShort] = useState(false);
  const [duplicate, setDuplicate] = useState<Application | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);

  const sorted = useMemo(() => [...apps].sort((a, b) => b.updatedAt - a.updatedAt), [apps]);
  const inProgress = sorted.find((a) => a.status === "draft" && stepIndex(a.step) < stepIndex("review"));
  const others = sorted.filter((a) => a !== inProgress);
  const empty = isLibraryEmpty(library);
  const size = librarySize(library);
  const words = posting.trim().split(/\s+/).filter(Boolean).length;
  const enough = words >= MIN_WORDS;
  const hasData = !empty || apps.length > 0;

  const start = (force = false) => {
    if (!force) {
      const existing = apps.find((a) => sameText(a.job.posting, posting));
      if (existing) {
        setDuplicate(existing);
        return;
      }
    }
    const app = createApplication(posting.trim());
    add(app);
    setPosting("");
    router.push(`/apply/?id=${app.id}`);
  };

  const submit = () => {
    if (!ready) return;
    if (!enough) {
      setTooShort(true);
      field.current?.focus();
      return;
    }
    start();
  };

  const help = tooShort
    ? `That's ${words} word${words === 1 ? "" : "s"}. Paste the whole description, at least ${MIN_WORDS} words, including what they're looking for.`
    : words > 0 && !enough
      ? `${words} of ${MIN_WORDS} words. Paste the whole description so we can find what matters.`
      : `Paste the whole posting: the title, what you'd do and what they're looking for (at least ${MIN_WORDS} words).`;

  return (
    <div className="mx-auto max-w-3xl">
      {note && (
        <div className="mb-6 flex items-start justify-between gap-3 rounded-xl bg-accent-soft px-4 py-3 text-sm text-fg" role="status">
          <p>{note}</p>
          <button className="btn-icon" onClick={dismissNote} aria-label="Dismiss">
            <XIcon />
          </button>
        </div>
      )}

      {inProgress && (
        <section className="pt-6 sm:pt-10" aria-labelledby="resume-heading">
          <h2 id="resume-heading" className="eyebrow">
            Pick up where you left off
          </h2>
          <Link href={`/apply/?id=${inProgress.id}`} className="card mt-2 flex items-center justify-between gap-4 p-4 transition hover:border-accent/50 sm:p-5">
            <span className="min-w-0">
              <span className="block font-semibold">{inProgress.job.title || "Untitled role"}</span>
              {inProgress.job.company && <span className="block text-sm text-muted">{inProgress.job.company}</span>}
              <span className="mt-1 block text-sm text-muted">
                Step {stepIndex(inProgress.step) + 1} of {STEPS.length}: {STEPS[stepIndex(inProgress.step)].title}
              </span>
            </span>
            <span className="btn btn-primary shrink-0">Continue</span>
          </Link>
        </section>
      )}

      <section className={inProgress ? "mt-12" : "pt-6 sm:pt-12"}>
        {inProgress ? (
          <h1 className="text-2xl font-semibold tracking-tight">Start a new application</h1>
        ) : (
          <>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Found your next opportunity?</h1>
            <p className="mt-3 text-lg text-muted">Paste the job description and let&apos;s build a resume that shows why you&apos;re the right person.</p>
          </>
        )}
        <form
          className="mt-6"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor="posting" className="mb-1.5 block text-sm font-medium text-fg">
            Job description
          </label>
          <textarea
            id="posting"
            ref={field}
            className={`input rounded-xl p-4 text-base leading-relaxed shadow-sm sm:text-base ${inProgress ? "min-h-36" : "min-h-56"}`}
            placeholder="Paste the full job description here"
            aria-describedby="posting-help"
            aria-invalid={tooShort || undefined}
            value={posting}
            onChange={(e) => setPosting(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <p id="posting-help" aria-live="polite" className={`mt-2 text-sm ${tooShort ? "text-bad" : "text-muted"}`}>
            {help}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-primary btn-lg" disabled={!ready}>
              {empty ? "Read this job →" : "Find my matches →"}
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
            {enough && <span className="hidden text-sm text-muted sm:inline">or press {shortcut}</span>}
          </div>
          {empty && (
            <p className="mt-3 text-sm text-muted">
              We&apos;ll read the job first. Your matches appear once Elevé knows your experience, which you can add below or after this step.
            </p>
          )}
          <p className="mt-3 flex items-center gap-1.5 text-sm text-muted">
            <LockIcon />
            Nothing you paste leaves this browser.
          </p>
          {!inProgress && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer font-medium text-accent">How Elevé works</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
                <li>Paste a job description. Elevé reads what the role asks for.</li>
                <li>It finds the experience in your career library that fits, and asks a few quick questions about the gaps.</li>
                <li>You get a resume tailored to this job, ready to download as PDF, Word or text.</li>
              </ol>
            </details>
          )}
        </form>

        {duplicate && (
          <div className="card mt-4 p-4" role="status">
            <p className="text-sm">
              You already started an application for this posting:{" "}
              <span className="font-medium">
                {[duplicate.job.title || "Untitled role", duplicate.job.company].filter(Boolean).join(" at ")}
              </span>
              , {progressLabel(duplicate)}.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/apply/?id=${duplicate.id}`} className="btn btn-primary" onClick={() => setPosting("")}>
                Continue that one
              </Link>
              <button type="button" className="btn" onClick={() => start(true)}>
                Start a new copy
              </button>
            </div>
          </div>
        )}
      </section>

      {ready &&
        (empty ? (
          <section className="mt-10 rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="font-semibold">Tell Elevé about your experience</h2>
            <p className="mt-1 text-sm text-muted">
              Elevé matches each job against your career history: your roles and what you achieved in them. Add it once and every application after that gets faster.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn btn-soft" onClick={() => setImportOpen(true)}>
                Import my resume
              </button>
              <button className="btn" onClick={() => setRoleOpen(true)}>
                Add a role by hand
              </button>
            </div>
          </section>
        ) : (
          <p className="mt-10 text-sm text-muted">
            Your career library: {size.roles} role{size.roles === 1 ? "" : "s"}, {size.achievements} achievement{size.achievements === 1 ? "" : "s"}, {size.skills} skills.{" "}
            <Link href="/library/" className="link">
              Review or add
            </Link>
          </p>
        ))}

      {ready && hasData && (
        <p className="mt-3 text-sm text-muted">
          Everything lives only in this browser.{" "}
          <span className={lastBackup ? "" : "text-warn"}>{lastBackup ? `Last backup ${timeAgo(lastBackup)}.` : "No backup yet."}</span>{" "}
          <button type="button" className="link" onClick={() => downloadBackup(library, apps)}>
            Download backup
          </button>
        </p>
      )}

      {others.length > 0 && (
        <section className="mt-10 mb-10" aria-labelledby="apps-heading">
          <div className="flex items-baseline justify-between">
            <h2 id="apps-heading" className="eyebrow">
              {inProgress ? "Other applications" : "Your applications"}
            </h2>
            {others.length > 5 && (
              <Link href="/applications/" className="link text-sm">
                See all {sorted.length}
              </Link>
            )}
          </div>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {others.slice(0, 5).map((a) => (
              <li key={a.id} className="flex items-center gap-2 pr-2 hover:bg-surface-2">
                <Link href={`/apply/?id=${a.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pl-4">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{a.job.title || "Untitled role"}</span>
                    <span className="block truncate text-sm text-muted">
                      {[a.job.company, progressLabel(a), `updated ${timeAgo(a.updatedAt)}`].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <StatusPill status={a.status} />
                </Link>
                <button
                  type="button"
                  className="btn-icon h-9 w-9 shrink-0"
                  aria-label={`Delete ${a.job.title || "application"}`}
                  onClick={() => window.confirm("Delete this application? Your career library is not affected.") && remove(a.id)}
                >
                  <XIcon />
                </button>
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

function LockIcon() {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}
