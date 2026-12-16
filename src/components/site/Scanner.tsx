"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { analyzeText } from "@/lib/ats-text";
import { extractText } from "@/lib/extract-text";
import type { CheckStatus } from "@/lib/ats";
import { ScoreRing } from "@/components/ui";
import { fromLink, type LinkedPosting } from "@/lib/engine/incoming";

const ICON: Record<CheckStatus, { icon: string; cls: string }> = {
  pass: { icon: "✓", cls: "bg-good-soft text-good" },
  warn: { icon: "!", cls: "bg-warn-soft text-warn" },
  fail: { icon: "✕", cls: "bg-bad-soft text-bad" },
};

export function Scanner() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [posting, setPosting] = useState("");
  const [title, setTitle] = useState("");
  const [over, setOver] = useState(false);
  const [linked, setLinked] = useState<LinkedPosting | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // A job handed over in the address fragment (e.g. "Open in Elevé" on Borderless) fills
  // in the target job. The fragment is cleared after, so a reload or a shared link
  // doesn't carry the posting along.
  useEffect(() => {
    const job = fromLink(window.location.hash);
    if (!job) return;
    setLinked(job);
    setTitle(job.title);
    setPosting(job.posting);
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  const report = useMemo(() => (text || file ? analyzeText(text, posting, title) : null), [text, file, posting, title]);

  // Only the latest file counts: a slow earlier file is cancelled and its
  // result ignored, so it can't replace the one chosen after it.
  const current = useRef<AbortController | null>(null);
  const load = async (f: File | undefined) => {
    if (!f) return;
    current.current?.abort();
    const job = new AbortController();
    current.current = job;
    setError("");
    setBusy(true);
    setFile(f);
    try {
      const extracted = await extractText(f, { signal: job.signal });
      if (current.current === job) setText(extracted);
    } catch (e) {
      if (current.current !== job) return;
      setText("");
      setError(e instanceof Error ? e.message : "Couldn't read that file.");
    } finally {
      if (current.current === job) setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Inputs */}
      <div className="space-y-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            load(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
          className={`card cursor-pointer border-2 border-dashed p-8 text-center transition ${over ? "border-accent bg-accent-soft" : "hover:border-accent/60"}`}
        >
          <input ref={inputRef} type="file" hidden accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={(e) => load(e.target.files?.[0])} />
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft"><svg viewBox="0 0 24 24" className="h-7 w-7 text-accent" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg></div>
          <p className="mt-4 font-semibold">{file ? file.name : "Drop your resume here"}</p>
          <p className="mt-1 text-sm text-muted">{busy ? "Reading…" : file ? "Click to choose a different file" : "PDF, Word .docx or text file. You can also click to browse."}</p>
          <p className="mt-3 text-xs text-muted">Your browser reads the file. Nothing is uploaded.</p>
        </div>
        {error && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}

        <div className="card space-y-3 p-5">
          <div>
            <p className="font-semibold">Target job, optional but recommended</p>
            <p className="text-sm text-muted">Paste a posting to see which keywords your resume is missing.</p>
          </div>
          {linked && (
            <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm">
              Filled in from the job you opened{linked.company ? <> at <strong>{linked.company}</strong></> : null}.{" "}
              {linked.url && (
                <a className="text-accent underline" href={linked.url} target="_blank" rel="noopener noreferrer">
                  View the posting
                </a>
              )}
              {!linked.posting && " Only the title came through: paste the job description below."}
            </p>
          )}
          <input className="input" placeholder="Job title, e.g. Senior Frontend Engineer" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="input min-h-40 text-sm" placeholder="Paste the full job description…" value={posting} onChange={(e) => setPosting(e.target.value)} />
        </div>

        {!file && (
          <button className="text-sm text-accent hover:underline" onClick={() => setText(SAMPLE_TEXT)}>
            No resume handy? Try a sample.
          </button>
        )}
      </div>

      {/* Results */}
      <div className="space-y-5">
        {!report ? (
          <div className="card grid h-full min-h-72 place-items-center p-10 text-center">
            <div>
              <p className="text-lg font-semibold">Your results appear here</p>
              <p className="mt-1 text-sm text-muted">You get a score, missing keywords and specific fixes in about a second.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="card flex flex-wrap items-center gap-6 p-6">
              <ScoreRing score={report.score} size={96} label="ATS score" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">ATS readiness</p>
                <p className="text-2xl font-bold">{report.grade}</p>
                <p className="mt-1 text-sm text-muted">
                  {report.stats.words} words · {report.stats.sections.length} sections found · {report.stats.quantified} results with numbers
                </p>
              </div>
              {report.keywordScore !== null && (
                <div className="text-center">
                  <ScoreRing score={report.keywordScore} size={72} label="Keyword match" />
                  <p className="mt-1 text-xs text-muted">Keyword match</p>
                </div>
              )}
            </div>

            {report.keywords && (
              <div className="card p-5">
                <p className="font-semibold">Keywords from the posting</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {report.keywords.map((k) => (
                    <span
                      key={k.term}
                      className={`chip ${k.matched ? "border-good/40 bg-good-soft text-good" : k.importance === "required" ? "border-bad/40 bg-bad-soft text-bad" : "border-warn/40 bg-warn-soft text-warn"}`}
                      title={k.matched ? "Found in your resume" : `Missing (${k.importance})`}
                    >
                      {k.matched ? "✓" : "+"} {k.term}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="card p-5">
              <p className="mb-3 font-semibold">Checks</p>
              <ul className="space-y-3">
                {report.checks.map((c) => (
                  <li key={c.id} className="flex gap-3">
                    <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${ICON[c.status].cls}`}>{ICON[c.status].icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-medium">{c.label}</p>
                        <span className="text-xs text-muted tabular-nums">
                          {c.points}/{c.max}
                        </span>
                      </div>
                      <p className="text-xs text-muted">{c.detail}</p>
                      {c.tip && <p className="mt-0.5 text-xs text-fg/80">→ {c.tip}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <details className="card p-5">
              <summary className="cursor-pointer font-semibold">The text an ATS extracts from your file</summary>
              <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-surface-2 p-3 text-xs whitespace-pre-wrap text-muted">{text || "(no text)"}</pre>
            </details>

            <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 p-6 text-white">
              <p className="text-lg font-semibold">Fix it in minutes with Elevé</p>
              <p className="mt-1 text-sm text-white/80">Paste a job description and Elevé will match it to your experience, ask about the gaps, and build a resume that applicant tracking systems can read. It's free, with no sign-up.</p>
              <Link href="/app/" className="mt-4 inline-flex rounded-xl bg-white px-5 py-2.5 font-semibold text-indigo-700">
                Open Elevé →
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const SAMPLE_TEXT = `Jordan Lee
Frontend Developer
jordan.lee@example.com | (555) 010-0142 | Remote | linkedin.com/in/example

SUMMARY
Frontend developer with 5 years of experience building responsive web apps with React and JavaScript.

EXPERIENCE
Frontend Developer, Brightline Media
Jan 2021 – Present
• Built a component library in React used by 6 product teams.
• Responsible for maintaining the marketing website.
• Improved Lighthouse performance score from 58 to 94.

Web Developer, Pixel Forge
Jun 2019 – Dec 2020
• Worked on client websites using HTML, CSS and jQuery.
• Migrated 12 sites to a headless CMS, cutting publishing time by 40%.

SKILLS
JavaScript, React, HTML, CSS, Sass, Git, Figma

EDUCATION
BA, Graphic Design, City College, 2019`;
