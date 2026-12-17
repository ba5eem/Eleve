"use client";

import { textOf, type Doc } from "./doc";
import { FORMAT_LABEL, gradeOf, type CheckStatus, type DownloadFormat, type ScanResult } from "./scan";

const STATUS_LABEL: Record<CheckStatus, string> = { pass: "Pass", warn: "Worth a look", fail: "Fix" };

export function ScanCard({
  noun,
  what,
  scanning,
  result,
  stale,
  doc,
  onRun,
  onJump,
  onDownload,
  formats = [],
  review,
}: {
  /** "line" or "paragraph". */
  noun: string;
  /** "resume" or "cover letter". */
  what: string;
  scanning: boolean;
  result: ScanResult | null;
  stale: boolean;
  doc: Doc;
  onRun: () => void;
  onJump: (id: string) => void;
  onDownload: (format: DownloadFormat) => void;
  formats?: DownloadFormat[];
  /** Owner only: the Review with Claude action. */
  review?: { busy: boolean; onRun: () => void };
}) {
  const reviewButton = review && (
    <button className="btn" onClick={review.onRun} disabled={review.busy} aria-busy={review.busy}>
      {review.busy ? "Claude is reading…" : "Review with Claude"}
    </button>
  );
  if (scanning) {
    return (
      <section className="scan is-running" aria-label="ATS scan" aria-busy="true">
        <div className="scan__intro">
          <h2>Scanning your {what}</h2>
          <p>Reading it the way an applicant tracking system does: plain text, top to bottom, matched against the posting.</p>
        </div>
        <div className="scan__progress" aria-hidden="true">
          <span />
        </div>
      </section>
    );
  }
  if (!result) {
    return (
      <section className="scan" aria-label="ATS scan">
        <div className="scan__intro">
          <h2>Ready when you are</h2>
          <p>
            Run the ATS scan to see your {what} the way hiring software reads it: a score, and the {noun}s worth changing, marked on the page.
          </p>
        </div>
        <div className="scan__actions">
          <button className="btn btn--primary btn--lg" onClick={onRun}>
            Run ATS scan
          </button>
          {reviewButton}
        </div>
      </section>
    );
  }
  const n = result.flags.length;
  // A flag still counts while its line hasn't changed since the scan.
  const open = result.flags.filter((f) => textOf(result.snapshot, f.id) === textOf(doc, f.id) && textOf(doc, f.id) !== "");
  const grade = gradeOf(result.score);
  return (
    <section className="scan is-done" aria-label="ATS scan result">
      <div className="scan__score">
        <span className="scan__figure num">{result.score}</span>
        <span className="scan__of">of 100</span>
        <span className={`tag ${grade === "Strong" ? "tag--good" : grade === "Good" ? "tag--in" : "tag--warn"}`}>{grade}</span>
      </div>
      <div className="scan__body">
        <h2>{n === 0 ? "Nothing to fix. This reads cleanly." : stale ? `You've made changes since this scan` : `${n} ${n === 1 ? noun : `${noun}s`} to look at`}</h2>
        <p>
          {n === 0
            ? "Download it, or keep editing and scan again."
            : stale
              ? `${open.length} of the ${n} marked ${n === 1 ? noun : `${noun}s`} ${open.length === 1 ? "is" : "are"} unchanged. Re-scan to update the score.`
              : `They're marked on the page. Change them the same way as any ${noun}: edit, replace from your library, move or remove.`}
        </p>
        {open.length > 0 && (
          <ul className="scan__flags">
            {open.map((f) => (
              <li key={f.id}>
                <button className="scan__flag" onClick={() => onJump(f.id)}>
                  <span className="scan__flag-text">{textOf(doc, f.id)}</span>
                  <span className="scan__flag-note">{f.notes[0]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <details className="scan__checks">
          <summary>All {result.checks.length} checks</summary>
          <ul>
            {result.checks.map((c) => (
              <li key={c.label}>
                <span className={`tag ${c.status === "pass" ? "tag--good" : c.status === "warn" ? "tag--warn" : "tag--bad"}`}>{STATUS_LABEL[c.status]}</span>
                <span>
                  <strong>{c.label}.</strong> {c.detail}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </div>
      <div className="scan__actions">
        <button className={`btn${stale ? " btn--primary" : ""}`} onClick={onRun}>
          Re-scan
        </button>
        <button className={`btn${stale ? "" : " btn--primary"}`} onClick={() => onDownload("pdf")}>
          Download PDF
        </button>
        {reviewButton}
        {formats.length > 0 && (
          <p className="scan__formats">
            Also as{" "}
            {formats.map((f, i) => (
              <span key={f}>
                {i > 0 && (i === formats.length - 1 ? " or " : ", ")}
                <button className="link" onClick={() => onDownload(f)}>
                  {FORMAT_LABEL[f]}
                </button>
              </span>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}
