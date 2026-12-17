"use client";

import { useEffect, useRef, useState } from "react";

/** What the import found, before anything is saved. */
export interface ImportPreview {
  ok: boolean;
  /** e.g. "Elevé career content library, version 1.0.0". */
  format: string;
  counts: { label: string; n: number }[];
  /** Imported records by status, e.g. { ready: 40, review: 12 }. */
  statuses: Record<string, number>;
  /** Plain-language notes: what's left out of packets, what had no place. */
  notes: string[];
  /** Why the file can't be imported, when ok is false. */
  problem?: string;
}

const MAX_BYTES = 5 * 1024 * 1024;

/** What is being imported: a career library file, or a resume. */
export type ImportKind = "json" | "resume";

const COPY: Record<ImportKind, { title: string; lead: string; choose: string; accept: string }> = {
  json: {
    title: "Import your library",
    lead: "Choose a JSON file in the Elevé career content library format. You'll see what it holds before anything is saved, and it never leaves this device.",
    choose: "Choose a JSON file",
    accept: "application/json,.json",
  },
  resume: {
    title: "Import a resume",
    lead: "Choose your resume as a PDF or Word file (.docx). Elevé reads its roles, lines, skills and education on this device; nothing is uploaded. You'll see what it found before anything is saved.",
    choose: "Choose a resume",
    accept: ".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain",
  },
};

/**
 * Import a career library from a JSON file, or a resume from a PDF or Word
 * file: choose a file, see what it holds, then import or cancel. Nothing is
 * saved until "Import".
 */
export function ImportPanel({
  kind = "json",
  read,
  onImport,
  onClose,
  guideHref,
  schemaHref,
}: {
  kind?: ImportKind;
  /** Turn the file into a preview. Pure: it must not save anything. Throw to say why it can't be read. */
  read: (file: File) => ImportPreview | Promise<ImportPreview>;
  onImport: (preview: ImportPreview) => void;
  onClose: () => void;
  guideHref?: string;
  schemaHref?: string;
}) {
  const [file, setFile] = useState<{ name: string; preview: ImportPreview } | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const take = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      if (kind === "json" && f.size > MAX_BYTES) throw new Error(`${f.name} is ${(f.size / 1048576).toFixed(1)} MB. The limit is 5 MB.`);
      setFile({ name: f.name, preview: await read(f) });
    } catch (err) {
      setFile({ name: f.name, preview: { ok: false, format: "", counts: [], statuses: {}, notes: [], problem: err instanceof Error ? err.message : "Couldn't read this file." } });
    } finally {
      setBusy(false);
    }
  };

  const p = file?.preview;
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div ref={ref} className="dialog" role="dialog" aria-modal="true" aria-labelledby="ev-import-title">
        <div className="replace__head">
          <h2 id="ev-import-title">{COPY[kind].title}</h2>
          <button className="btn btn--quiet" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="replace__body">
          {!p ? (
            <>
              <p className="dialog__lead">{COPY[kind].lead}</p>
              <div
                className={`drop${over ? " is-over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(false);
                  take(e.dataTransfer.files[0]);
                }}
              >
                <button className="btn btn--primary btn--lg" disabled={busy} onClick={() => inputRef.current?.click()}>
                  {busy ? "Reading…" : COPY[kind].choose}
                </button>
                <span className="drop__hint">or drop it here</span>
                <input ref={inputRef} type="file" accept={COPY[kind].accept} hidden onChange={(e) => take(e.target.files?.[0])} />
              </div>
            </>
          ) : !p.ok ? (
            <div className="dialog__problem" role="alert">
              <strong>{file!.name} can&apos;t be imported.</strong> {p.problem}
            </div>
          ) : (
            <>
              <p className="dialog__lead">
                <strong>{file!.name}</strong>, {p.format}.
              </p>
              <ul className="counts">
                {p.counts.map((c) => (
                  <li key={c.label}>
                    <span className="num">{c.n}</span>
                    <span>{c.label}</span>
                  </li>
                ))}
              </ul>
              <div className="dialog__statuses">
                {Object.entries(p.statuses).map(([s, n]) => (
                  <span key={s} className={`tag ${s === "ready" ? "tag--good" : s === "review" ? "tag--warn" : "tag--out"}`}>
                    {n} {s}
                  </span>
                ))}
              </div>
              {p.notes.map((n) => (
                <p key={n} className="dialog__note">
                  {n}
                </p>
              ))}
            </>
          )}
          {kind === "json" && (
            <p className="dialog__links">
              How to write a file: {guideHref ? <a href={guideHref}>the format guide</a> : "the format guide"} and {schemaHref ? <a href={schemaHref}>the JSON Schema</a> : "the JSON Schema"}.
            </p>
          )}
        </div>
        <div className="replace__foot">
          {p && (
            <button className="btn" onClick={() => setFile(null)}>
              Choose another
            </button>
          )}
          <button className="btn btn--primary" disabled={!p?.ok} onClick={() => p && onImport(p)}>
            Import
          </button>
        </div>
      </div>
    </>
  );
}
