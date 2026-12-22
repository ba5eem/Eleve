"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeText } from "@/lib/ats-text";
import { extractText, readProblem } from "@/lib/extract-text";
import type { CheckStatus } from "@/lib/ats";
import { fromLink, type LinkedPosting } from "@/lib/engine/incoming";

const STATUS: Record<CheckStatus, { label: string; cls: string }> = {
  pass: { label: "Passes", cls: "tag--good" },
  warn: { label: "Worth a look", cls: "tag--warn" },
  fail: { label: "Fix this", cls: "tag--bad" },
};

/** The free ATS scanner: a resume file (and optionally a posting) in, a score and specific fixes out. Nothing leaves the browser. */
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

  const report = useMemo(() => (text.trim() ? analyzeText(text, posting, title) : null), [text, posting, title]);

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
      if (current.current !== job) return;
      setText(extracted);
      if (!extracted.trim()) setError("There's no text in that file. If it's a scan or a picture, save your resume as a PDF with real text: an applicant tracking system can't read this one either.");
    } catch (e) {
      if (current.current !== job) return;
      setText("");
      setError(`Elevé couldn't read ${f.name}. ${readProblem(e)}`);
    } finally {
      if (current.current === job) setBusy(false);
    }
  };

  const fixes = report ? report.checks.filter((c) => c.status !== "pass").length : 0;

  return (
    <div className="container scanner">
      <div className="scanner__inputs">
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
          aria-label={file ? `Resume file: ${file.name}. Choose a different file` : "Choose your resume file"}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`drop${over ? " is-over" : ""}${file ? " has-file" : ""}`}
        >
          <input
            ref={inputRef}
            type="file"
            hidden
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              void load(f);
            }}
          />
          <span className="drop__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5M9 13h6M9 17h4" />
            </svg>
          </span>
          <strong className="drop__title">{file ? file.name : "Drop your resume here"}</strong>
          <span className="drop__hint">{busy ? "Reading…" : file ? "Click to choose a different file" : "PDF, Word .docx or a text file. Or click to browse."}</span>
          <span className="drop__note">Your browser reads the file. Nothing is uploaded.</span>
        </div>
        {error && (
          <p className="scanner__error" role="alert">
            {error}
          </p>
        )}

        <div className="panel scanner__job">
          <h2>Target job</h2>
          <p>Optional, and worth it: paste a posting to see which of its keywords your resume is missing.</p>
          {linked && (
            <p className="scanner__linked">
              Filled in from the job you opened{linked.company ? <> at <strong>{linked.company}</strong></> : null}.{" "}
              {linked.url && (
                <a href={linked.url} target="_blank" rel="noopener noreferrer">
                  View the posting
                </a>
              )}
              {!linked.posting && " Only the title came through: paste the job description below."}
            </p>
          )}
          <div className="form__field">
            <label htmlFor="scan-title">Job title</label>
            <input id="scan-title" placeholder="e.g. Senior Frontend Engineer" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="form__field">
            <label htmlFor="scan-posting">Job description</label>
            <textarea id="scan-posting" rows={8} placeholder="Paste the full job description…" value={posting} onChange={(e) => setPosting(e.target.value)} />
          </div>
        </div>

        {!file && !text && (
          <button type="button" className="btn btn--quiet scanner__sample" onClick={() => setText(SAMPLE_TEXT)}>
            No resume handy? Try a sample.
          </button>
        )}
      </div>

      <div className="scanner__results" aria-live="polite">
        {!report ? (
          <div className="scanner__empty">
            <h2>Your results appear here</h2>
            <p>A score out of 100, the keywords you&apos;re missing and specific fixes, in about a second.</p>
          </div>
        ) : (
          <>
            <section className="result" aria-label="ATS score">
              <div className="result__score">
                <span className="scan__figure num">{report.score}</span>
                <span className="scan__of">ATS score of 100</span>
              </div>
              <div className="result__body">
                <h2>{report.grade}</h2>
                <p>
                  {report.stats.words} words · {report.stats.sections.length} sections found · {report.stats.quantified} results with numbers
                </p>
                <p className="result__sum">{fixes === 0 ? "Every check passes." : `${fixes} ${fixes === 1 ? "thing" : "things"} worth fixing below.`}</p>
              </div>
              {report.keywordScore !== null && (
                <div className="result__score result__score--side">
                  <span className="scan__figure num">{report.keywordScore}</span>
                  <span className="scan__of">Keyword match</span>
                </div>
              )}
            </section>

            {report.keywords && (
              <section className="result-block">
                <h2>Keywords from the posting</h2>
                <ul className="result__keys">
                  {report.keywords.map((k) => (
                    <li key={k.term} className={`tag ${k.matched ? "tag--good" : k.importance === "required" ? "tag--bad" : "tag--warn"}`}>
                      {k.matched ? "✓" : "+"} {k.term}
                      <span className="visually-hidden">{k.matched ? ", in your resume" : `, missing (${k.importance})`}</span>
                    </li>
                  ))}
                </ul>
                <p className="result-block__key">
                  <span className="tag tag--good">✓ in your resume</span> <span className="tag tag--bad">+ missing, required</span> <span className="tag tag--warn">+ missing, preferred</span>
                </p>
              </section>
            )}

            <section className="result-block">
              <h2>Checks</h2>
              <ul className="result__checks">
                {report.checks.map((c) => (
                  <li key={c.id}>
                    <span className={`tag ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
                    <div>
                      <p className="result__check-head">
                        <strong>{c.label}</strong>
                        <span className="num">
                          {c.points}/{c.max}
                        </span>
                      </p>
                      <p>{c.detail}</p>
                      {c.tip && <p className="result__tip">{c.tip}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <details className="result-block result__text">
              <summary>The text an ATS pulls from your file</summary>
              <pre>{text || "(no text)"}</pre>
            </details>

            <div className="callout callout--accent">
              <div>
                <h2>Fix it with Elevé</h2>
                <p>Paste a job and Elevé builds a resume from your own experience that answers it, then scans it the same way. Free, with no sign-up.</p>
              </div>
              <a href="/app/" className="btn btn--primary btn--lg">
                Open the app
              </a>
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
