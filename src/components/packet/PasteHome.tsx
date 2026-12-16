"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApplications, useCareer, useReady } from "@/lib/store";
import { useSession } from "@/lib/state/session";
import { STATUSES, type Application } from "@/lib/engine/application";
import { isLibraryEmpty, librarySize } from "@/lib/engine/career";
import { downloadBackup, useLastBackup } from "@/lib/backup-file";
import { generatePacket } from "@/lib/generate-client";
import { ImportResume } from "@/components/app/ImportResume";
import { RoleForm } from "@/components/app/RoleForm";
import { STATUS_DOT, timeAgo } from "@/components/app/bits";
import { atRisk, usePersistence } from "@/lib/persistence";
import { fromFile, fromLink, fromShare, linkedToIncoming } from "@/lib/engine/incoming";
import { extractText } from "@/lib/extract-text";
import { toast } from "@/components/ui";
import { STAGES, StageSwatch } from "./stages";
import { SetupChecklist } from "./SetupChecklist";
import { setupComplete, setupSteps } from "@/lib/engine/setup";

const SETUP_HIDDEN = "eleve:setup-hidden";

/** A posting shorter than this is almost certainly not the whole description. */
export const MIN_WORDS = 15;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const sameText = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();


/**
 * The paste screen: one field for the posting, one optional link, and one
 * action. Generating reads the posting, matches it against the library and
 * assembles the packet in a background worker, then opens it.
 */
export function PasteHome() {
  const ready = useReady();
  const router = useRouter();
  const apps = useApplications((s) => s.apps);
  const library = useCareer((s) => s.library);
  const note = useCareer((s) => s.migrationNote);
  const dismissNote = useCareer((s) => s.dismissNote);
  const posting = useSession((s) => s.posting);
  const url = useSession((s) => s.url);
  const setPosting = useSession((s) => s.setPosting);
  const setUrl = useSession((s) => s.setUrl);
  const begin = useSession((s) => s.begin);
  const savedId = useSession((s) => s.savedId);
  const clearSession = useSession((s) => s.clear);
  const lastBackup = useLastBackup();
  const { persisted } = usePersistence();
  const risky = atRisk(persisted, lastBackup);
  const field = useRef<HTMLTextAreaElement>(null);

  const [canPaste, setCanPaste] = useState(false);
  const [tooShort, setTooShort] = useState(false);
  const [duplicate, setDuplicate] = useState<Application | null>(null);
  const [running, setRunning] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  useEffect(() => setCanPaste(typeof navigator !== "undefined" && !!navigator.clipboard?.readText), []);
  // A packet that was saved is done: the next visit starts with an empty field.
  useEffect(() => {
    if (savedId) clearSession();
  }, [savedId, clearSession]);
  // A posting shared from another app (?title=&text=&url=) or opened as a file.
  const [incoming, setIncoming] = useState<string | null>(null);
  useEffect(() => {
    // A posting handed over in the address fragment, e.g. "Open in Elevé" on Borderless:
    // /app/#title=…&company=…&url=…&jd=…. The fragment never reaches a server. It wins over
    // the query, which Borderless also fills with the title and link as a fallback.
    const linked = fromLink(window.location.hash);
    const q = new URLSearchParams(window.location.search);
    if (linked) {
      const job = linkedToIncoming(linked);
      window.history.replaceState(null, "", window.location.pathname);
      begin(job.posting, job.url);
      edit(job.posting);
      setIncoming(job.note);
    } else if (q.has("text") || q.has("url") || q.has("title")) {
      const shared = fromShare({ title: q.get("title"), text: q.get("text"), url: q.get("url") });
      window.history.replaceState(null, "", window.location.pathname);
      if (shared) {
        // A new posting replaces the whole session: no old text, link, title or saved id left over.
        begin(shared.posting, shared.url);
        edit(shared.posting);
        setIncoming(shared.note);
      }
    }
    const launch = (window as Window & { launchQueue?: { setConsumer: (fn: (p: { files?: FileSystemFileHandle[] }) => void) => void } }).launchQueue;
    launch?.setConsumer(async ({ files }) => {
      const handle = files?.[0];
      if (!handle) return;
      try {
        const file = await handle.getFile();
        const read = fromFile(file.name, await extractText(file));
        if (read.posting) {
          begin(read.posting, "");
          edit(read.posting);
        }
        setIncoming(read.note);
      } catch (e) {
        setIncoming(e instanceof Error && e.message ? e.message : "That file couldn't be read. Copy the posting's text and paste it here instead.");
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [needLibrary, setNeedLibrary] = useState(false);
  const [setupHidden, setSetupHidden] = useState(true);
  useEffect(() => {
    try {
      setSetupHidden(localStorage.getItem(SETUP_HIDDEN) === "1");
    } catch {
      setSetupHidden(false);
    }
  }, []);
  const steps = setupSteps(library, lastBackup);
  const showSetup = !isLibraryEmpty(library) && !setupHidden && !setupComplete(steps);
  const hideSetup = () => {
    setSetupHidden(true);
    try {
      localStorage.setItem(SETUP_HIDDEN, "1");
    } catch {
      // Private mode: it shows again next visit.
    }
  };

  const words = posting.trim().split(/\s+/).filter(Boolean).length;
  const enough = words >= MIN_WORDS;
  const empty = isLibraryEmpty(library);
  const size = librarySize(library);
  const recent = useMemo(() => [...apps].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4), [apps]);
  const sentScores = apps.filter((a) => a.sent).map((a) => a.sent!.alignment);
  const avgFit = sentScores.length ? Math.round(sentScores.reduce((s, x) => s + x, 0) / sentScores.length) : null;

  const edit = (text: string) => {
    setPosting(text);
    setTooShort(false);
    setDuplicate(null);
  };

  const go = async (force = false) => {
    if (!ready || running) return;
    if (!enough) {
      setTooShort(true);
      field.current?.focus();
      return;
    }
    if (isLibraryEmpty(library)) {
      setNeedLibrary(true);
      setImportOpen(true);
      return;
    }
    if (!force) {
      const existing = apps.find((a) => sameText(a.job.posting, posting));
      if (existing) {
        setDuplicate(existing);
        return;
      }
    }
    setRunning(true);
    const text = posting.trim();
    begin(text, url.trim());
    try {
      // Let the pipeline show for a beat even when the worker is instant.
      await Promise.all([generatePacket(text, library, { url: url.trim() }), new Promise((r) => setTimeout(r, 650))]);
      router.push("/packet/");
    } catch (e) {
      console.error(e);
      toast("Something went wrong reading that posting. Try again, or paste it once more.");
      setRunning(false);
    }
  };

  const help = tooShort
    ? `That's ${words} word${words === 1 ? "" : "s"}. Paste the whole description, at least ${MIN_WORDS} words, including what they're looking for.`
    : words > 0 && !enough
      ? `${words} of ${MIN_WORDS} words. Paste the whole description so the requirements can be read.`
      : "Paste the whole posting: the title, what you'd do and what they're looking for.";

  return (
    <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr] lg:gap-6">
      {note && (
        <div className="tile flex items-start justify-between gap-3 bg-accent-soft px-5 py-4 text-sm lg:col-span-2" role="status">
          <p>{note}</p>
          <button className="btn btn-sm" onClick={dismissNote}>
            Dismiss
          </button>
        </div>
      )}

      <form
        className="tile tint-rise flex min-w-0 flex-col bg-st-posting p-5 sm:p-8 lg:min-h-[640px] lg:p-10"
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold">
            <span className="display mr-1.5 text-[15px]">01</span>Posting
          </span>
          <span className="label-quiet hidden sm:inline">Nothing you paste leaves this browser</span>
        </div>
        <h1 className="display mt-4 mb-5 text-[38px] leading-[0.92] min-[400px]:text-[44px] sm:text-[64px] lg:text-[78px]">
          Paste a job.
          <br />
          Get the packet.
        </h1>
        <label htmlFor="posting" className="sr-only">
          Job description
        </label>
        {incoming && (
          <p role="status" className="mb-3 flex items-start justify-between gap-3 rounded-[12px] bg-st-send px-3.5 py-2 text-sm">
            <span>{incoming}</span>
            <button type="button" className="link shrink-0" onClick={() => setIncoming(null)}>
              Dismiss
            </button>
          </p>
        )}
        <textarea
          id="posting"
          ref={field}
          className="input min-h-56 flex-1 resize-y p-4 text-base leading-relaxed sm:min-h-64"
          placeholder="Paste the full job posting here"
          aria-describedby="posting-help"
          aria-invalid={tooShort || undefined}
          value={posting}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <p id="posting-help" aria-live="polite" className={`mt-2 text-sm ${tooShort ? "font-medium text-bad" : "text-muted"}`}>
          {help}
        </p>
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <label className="flex min-h-11 flex-1 items-center gap-2.5 rounded-[14px] bg-wash px-3.5">
            <span className="label-quiet shrink-0">Link, for reference</span>
            <input
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="example.com/careers/123"
              inputMode="url"
              autoComplete="off"
            />
          </label>
          <div className="flex gap-2.5">
            {canPaste && (
              <button
                type="button"
                className="btn flex-1 sm:flex-none"
                onClick={async () => {
                  try {
                    const text = (await navigator.clipboard.readText()).trim();
                    if (text) edit(text);
                    else toast("Your clipboard is empty. Copy the job posting first.");
                  } catch {
                    toast("Couldn't read the clipboard. Paste into the box instead.");
                  }
                }}
              >
                <ClipIcon />
                Paste
              </button>
            )}
            <button type="submit" className="btn btn-go flex-1 sm:flex-none" disabled={!ready || running}>
              {running ? "Reading…" : "Generate"}
              <ArrowIcon />
            </button>
          </div>
        </div>
        <p className="mt-2 text-[13px] text-muted">A link alone can&apos;t be read offline. The posting text is what gets matched.</p>

        {duplicate && (
          <div className="mt-4 rounded-[14px] bg-wash p-4" role="status">
            <p className="text-sm">
              You already have this posting:{" "}
              <span className="font-semibold">{[duplicate.job.title || "Untitled role", duplicate.job.company].filter(Boolean).join(" at ")}</span>,{" "}
              {STATUSES.find((s) => s.id === duplicate.status)?.label.toLowerCase()} {timeAgo(duplicate.updatedAt)}.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/packet/?id=${duplicate.id}`} className="btn btn-primary btn-sm">
                Open it
              </Link>
              <button type="button" className="btn btn-sm" onClick={() => void go(true)}>
                Generate a new one
              </button>
            </div>
          </div>
        )}
      </form>

      <div className="flex min-w-0 flex-col gap-4">
        <section aria-labelledby="pipeline-heading">
          <h2 id="pipeline-heading" className="label-quiet mb-2">
            {running ? "Building your packet" : "What you get"}
          </h2>
          <ol className="relative space-y-3 pl-11">
            <span aria-hidden className="absolute top-8 bottom-8 left-[17px] w-[3px] rounded bg-fg" />
            {STAGES.slice(1).map((s, i) => (
              <li key={s.id} className="tint-rise relative" style={{ animationDelay: `${i * 70}ms` }}>
                <StageSwatch stage={s} className="absolute top-1/2 -left-[34px] h-[18px] w-[18px] -translate-y-1/2" />
                <div className={`tile flex min-h-[76px] items-center gap-4 px-5 py-3 ${s.tone}`}>
                  <span className="display w-10 text-[30px]">{s.n}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{s.label}</span>
                    <span className="block text-[13px] text-muted">{s.promise}</span>
                    {running && (
                      <span className="mt-2 block h-1.5 overflow-hidden rounded bg-rule">
                        <span className="tint-grow-x block h-full bg-tangerine" style={{ animationDelay: `${i * 120}ms` }} />
                      </span>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {ready && (
          <div className="grid gap-4 sm:grid-cols-2">
            {showSetup && <SetupChecklist steps={steps} onImport={() => setImportOpen(true)} onAddRole={() => setRoleOpen(true)} onHide={hideSetup} onBackup={() => downloadBackup(library, apps)} />}
            {empty ? (
              <section className={`tile p-5 sm:col-span-2 ${needLibrary ? "bg-st-send" : "bg-sand"}`} role={needLibrary ? "alert" : undefined}>
                <h2 className="font-semibold">Your library is empty</h2>
                <p className="mt-1 text-sm text-muted">
                  {needLibrary
                    ? "Add your experience first. Every line in a packet comes from your library, so there's nothing to match yet. Your posting stays here."
                    : "Every line in a packet comes from your library. Import a resume once; each posting after that takes seconds."}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="btn btn-primary btn-sm" onClick={() => setImportOpen(true)}>
                    Import my resume
                  </button>
                  <button className="btn btn-sm" onClick={() => setRoleOpen(true)}>
                    Add a role by hand
                  </button>
                </div>
              </section>
            ) : (
              <Link href="/library/" className="tile flex flex-col bg-sand p-5 transition hover:brightness-[0.98]">
                <span className="label-quiet">Library</span>
                <span className="display mt-1 text-[40px] leading-none">
                  {size.achievements} <span className="text-[18px]">{size.achievements === 1 ? "line" : "lines"}</span>
                </span>
                <span className="label-quiet mt-1">
                  {plural(size.roles, "role")} · {plural(size.skills, "skill")} · {plural((library.letterParagraphs ?? []).length, "letter paragraph")}
                </span>
              </Link>
            )}
            {recent.length > 0 && (
              <Link href="/applications/" className={`tile flex flex-col bg-sand p-5 transition hover:brightness-[0.98] ${empty ? "sm:col-span-2" : ""}`}>
                <span className="label-quiet">{avgFit != null ? `Average fit · ${sentScores.length} sent` : `${apps.length} application${apps.length === 1 ? "" : "s"}`}</span>
                {avgFit != null && <span className="display mt-1 text-[40px] leading-none">{avgFit}</span>}
                <span className="mt-2 block">
                  {recent.map((a) => (
                    <span key={a.id} className="flex items-center gap-2 py-1 text-sm">
                      <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT[a.status]}`} />
                      <span className="min-w-0 flex-1 truncate font-semibold">{a.job.company || a.job.title || "Untitled"}</span>
                      <span className="text-muted">{STATUSES.find((s) => s.id === a.status)?.label}</span>
                    </span>
                  ))}
                </span>
              </Link>
            )}
          </div>
        )}

        {ready && (!empty || apps.length > 0) && (
          <p className="text-sm text-muted">
            Everything lives only in this browser.{" "}
            <span className={risky ? "font-medium text-warn" : ""}>
              {lastBackup ? `Last backup ${timeAgo(lastBackup)}.` : "No backup yet."}
              {risky && persisted !== true && " This browser may clear its data when space runs low."}
            </span>{" "}
            <button type="button" className="link" onClick={() => downloadBackup(library, apps)}>
              Download backup
            </button>
          </p>
        )}
      </div>

      <ImportResume open={importOpen} onClose={() => setImportOpen(false)} />
      {roleOpen && <RoleForm open onClose={() => setRoleOpen(false)} />}
    </div>
  );
}

function ArrowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function ClipIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3h6v3H9zM7 4.5H5V21h14V4.5h-2" />
    </svg>
  );
}
