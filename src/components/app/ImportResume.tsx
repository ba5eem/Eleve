"use client";

import { useRef, useState } from "react";
import { EXTRACT_LIMITS, extractText } from "@/lib/extract-text";
import { parseResumeText, type ParseResult } from "@/lib/engine/import";
import { excludedMessage, isContentLibrary, libraryFromContentLibrary } from "@/lib/engine/content-library";
import { takeSnapshot } from "@/lib/snapshots";
import { allAchievements, mergeLibraries, roleLabel } from "@/lib/engine/career";
import { useCareer } from "@/lib/store";
import { Modal, toast } from "@/components/ui";

/**
 * Import an existing resume into the career library. The file is read in the
 * browser (pdf.js / mammoth); nothing is uploaded. The user sees what was
 * found before anything is saved.
 */
export function ImportResume({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: () => void }) {
  const [mode, setMode] = useState<"file" | "paste">("file");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // `note` explains what a career content file left out.
  const [result, setResult] = useState<(ParseResult & { note?: string; content?: boolean }) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const setLibrary = useCareer((s) => s.setLibrary);
  // Only the latest file counts (see Scanner): earlier reads are cancelled.
  const current = useRef<AbortController | null>(null);

  const reset = () => {
    current.current?.abort();
    current.current = null;
    setBusy(false);
    setResult(null);
    setText("");
    setError("");
  };

  const readFile = async (file: File) => {
    current.current?.abort();
    const job = new AbortController();
    current.current = job;
    setBusy(true);
    setError("");
    try {
      if (/\.json$/i.test(file.name) || file.type === "application/json") {
        let data: unknown;
        try {
          data = JSON.parse(await file.text());
        } catch {
          throw new Error("That JSON file couldn't be read.");
        }
        if (current.current !== job) return;
        if (!isContentLibrary(data)) throw new Error("That JSON file isn't a career content library. To restore an Elevé backup, use Restore in Backup and data.");
        const { library, excluded, skipped } = libraryFromContentLibrary(data);
        const note = [excludedMessage(excluded), skipped ? `${skipped} record${skipped === 1 ? "" : "s"} couldn't be used.` : ""].filter(Boolean).join(" ");
        setResult({ library, unplaced: [], note, content: true });
        return;
      }
      const raw = await extractText(file, { signal: job.signal });
      if (current.current !== job) return;
      if (raw.trim().split(/\s+/).length < 30) throw new Error("We couldn't read much text from that file. If it's a scanned image, try pasting the text instead.");
      setResult(parseResumeText(raw));
    } catch (e) {
      if (current.current === job) setError((e as Error).message || "That file couldn't be read.");
    } finally {
      if (current.current === job) setBusy(false);
    }
  };

  const save = () => {
    if (!result) return;
    let message = "";
    // Reads the current library synchronously, before the import below changes it.
    void takeSnapshot("import");
    setLibrary((lib) => {
      const { library, report } = mergeLibraries(lib, result.library);
      const parts = [
        report.rolesAdded && `${report.rolesAdded} role${report.rolesAdded > 1 ? "s" : ""}`,
        report.achievementsAdded && `${report.achievementsAdded} achievement${report.achievementsAdded > 1 ? "s" : ""}`,
        report.skillsAdded && `${report.skillsAdded} skill${report.skillsAdded > 1 ? "s" : ""}`,
        report.projectsAdded && `${report.projectsAdded} project${report.projectsAdded > 1 ? "s" : ""}`,
        report.letterParagraphsAdded && `${report.letterParagraphsAdded} letter paragraph${report.letterParagraphsAdded > 1 ? "s" : ""}`,
      ].filter(Boolean);
      message = parts.length ? `Added ${parts.join(", ")} to your career library.` : `Everything in that ${result.content ? "file" : "resume"} was already in your library.`;
      if (report.duplicatesSkipped) message += ` Skipped ${report.duplicatesSkipped} duplicate${report.duplicatesSkipped > 1 ? "s" : ""}.`;
      return library;
    });
    toast(message);
    reset();
    onClose();
    onDone?.();
  };

  const lib = result?.library;
  return (
    <Modal open={open} onClose={() => { reset(); onClose(); }} title="Import your resume" wide>
      {!result ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">We&apos;ll read your roles, achievements, skills and education so you never have to type them again. The file is read on your device and never uploaded.</p>
          <div className="flex gap-1 rounded-lg bg-surface-2 p-1 text-sm" role="tablist">
            {(["file", "paste"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} className={`flex-1 rounded-md px-3 py-1.5 ${mode === m ? "bg-surface font-medium shadow-sm" : "text-muted"}`} onClick={() => setMode(m)}>
                {m === "file" ? "Upload a file" : "Paste text"}
              </button>
            ))}
          </div>
          {mode === "file" ? (
            <div
              className="grid place-items-center rounded-xl border-2 border-dashed border-line px-4 py-10 text-center"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) readFile(f);
              }}
            >
              <p className="font-medium">Drop your resume here</p>
              <p className="mt-1 text-sm text-muted">PDF, Word (.docx), text, or a career content library (.json)</p>
              <button className="btn btn-primary mt-4" disabled={busy} onClick={() => fileRef.current?.click()}>
                {busy ? "Reading…" : "Choose a file"}
              </button>
              <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md,.json,application/pdf,application/json" className="sr-only" aria-label="Resume file" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} />
            </div>
          ) : (
            <div>
              <label className="label" htmlFor="paste-resume">
                Resume text
              </label>
              <textarea id="paste-resume" className="input min-h-56 font-mono text-xs" maxLength={EXTRACT_LIMITS.chars} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the full text of your resume…" />
              <button className="btn btn-primary mt-3" disabled={text.trim().split(/\s+/).length < 20} onClick={() => setResult(parseResumeText(text))}>
                Read my resume
              </button>
            </div>
          )}
          {error && (
            <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad" role="alert">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm">
            Here&apos;s what we found. You can edit anything later in your career library.
          </p>
          <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {[
              ["Roles", lib!.roles.length],
              ["Achievements", allAchievements(lib!).length],
              ["Skills", lib!.skills.length],
              ["Education & certs", lib!.credentials.length],
              ...(result.content
                ? [
                    ["Projects", lib!.projects.length],
                    ["Headlines", lib!.headlines.length],
                    ["Summaries", lib!.summaries.length],
                    ["Letter paragraphs", lib!.letterParagraphs.length],
                  ]
                : []),
            ].map(([k, v]) => (
              <li key={k as string} className="rounded-lg bg-surface-2 px-3 py-2">
                <p className="text-lg font-semibold tabular-nums">{v}</p>
                <p className="text-xs text-muted">{k}</p>
              </li>
            ))}
          </ul>
          {result.note && <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">{result.note} Achievements without an employer are kept under Other achievements.</p>}
          {lib!.profile.name && (
            <p className="text-sm text-muted">
              Contact: {[lib!.profile.name, lib!.profile.email, lib!.profile.location].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className="max-h-72 space-y-2 overflow-auto">
            {lib!.roles.map((r) => (
              <details key={r.id} className="rounded-lg border border-line px-3 py-2">
                <summary className="cursor-pointer text-sm">
                  <span className="font-medium">{roleLabel(r)}</span>{" "}
                  <span className="text-muted">
                    {[r.start, r.end].filter(Boolean).join(" – ")} · {r.achievements.length} achievement{r.achievements.length === 1 ? "" : "s"}
                  </span>
                </summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                  {r.achievements.map((a) => (
                    <li key={a.id}>{a.text}</li>
                  ))}
                </ul>
              </details>
            ))}
            {result.unplaced.length > 0 && (
              <details className="rounded-lg border border-line px-3 py-2">
                <summary className="cursor-pointer text-sm text-muted">{result.unplaced.length} line(s) we couldn&apos;t place</summary>
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  {result.unplaced.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          {!lib!.roles.length && <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">We didn&apos;t recognize any roles. You can still save the skills and add roles yourself.</p>}
          <div className="flex justify-between gap-2">
            <button className="btn btn-ghost" onClick={reset}>
              ← Try another file
            </button>
            <button className="btn btn-primary" onClick={save}>
              Add to my career library
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
