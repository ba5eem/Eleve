"use client";

import { useMemo, useState } from "react";
import type { Flow } from "../useFlow";
import { draftToResume, saveVersion, setStatus, SECTION_LABEL, sectionsFor, type ResumeSection } from "@/lib/engine/application";
import { finishExport, unskipRequirement } from "@/lib/engine/flow";
import { biggestGains, type Gain } from "@/lib/engine/score";
import { downloadResume, FORMATS, type ExportFormat } from "@/lib/export";
import { toPlainText } from "@/lib/export/text";
import { ResumePreview } from "@/components/ResumePreview";
import { Bar, StatusSelect, StepFooter, timeAgo } from "../bits";
import { toast } from "@/components/ui";

export function ReviewStep({ flow, onBack }: { flow: Flow; onBack: () => void }) {
  const { app, lib, score, report, setApp, transition } = flow;
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const resume = useMemo(() => (app?.draft ? draftToResume(app.draft, lib, app) : null), [app, lib]);
  if (!app || !app.draft || !resume || !score || !report) return null;

  const supported = score.requirements.filter((r) => r.status === "shown");
  const partial = score.requirements.filter((r) => r.status === "listed" || r.status === "related");
  const missing = score.requirements.filter((r) => r.status === "missing");
  const issues = score.checks.filter((c) => c.status !== "pass");
  const start = app.baseline;
  const sections = sectionsFor(app.draft, report);

  const exportAs = async (f: ExportFormat) => {
    setBusy(f);
    // One snapshot for both the file and the saved version, so edits made
    // while the file is being generated can't make them differ.
    const snapshot = { resume: structuredClone(resume), draft: structuredClone(app.draft) };
    try {
      const { printed } = await downloadResume(snapshot.resume, f);
      if (printed) {
        toast(printed);
        return;
      }
      const label = `${FORMATS.find((x) => x.id === f)?.label ?? f} export`;
      transition((s) => finishExport({ app: saveVersion(s.app, s.lib, label, snapshot.resume), lib: s.lib }, snapshot.draft));
      toast("Downloaded. This version is saved with the application.");
    } catch (e) {
      console.error(e);
      toast("Export failed. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const revisit = (s: ResumeSection) => setApp((a) => ({ ...a, step: "resume", section: s }));
  const gains = biggestGains(score, 3);
  const act = (g: Gain) =>
    g.action === "add-example" ? setApp((a) => ({ ...unskipRequirement(a, g.requirementId), step: "story" })) : revisit("experience");

  return (
    <div className="space-y-8">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 overflow-x-auto rounded-xl border border-line bg-neutral-100 p-2 sm:p-4 dark:bg-neutral-900">
          <ResumePreview resume={resume} embedded />
        </div>

        <div className="space-y-5">
          <section className="card p-4">
            <p className="font-semibold">Your resume is ready</p>
            <p className="mt-1 text-sm text-muted">Download it in the format the application asks for. PDF works for most; some portals prefer Word.</p>
            <div className="mt-3 grid gap-2">
              <button className="btn btn-primary btn-lg" disabled={!!busy} onClick={() => exportAs("pdf")}>
                {busy === "pdf" ? "Preparing…" : "Download PDF"}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button className="btn" disabled={!!busy} onClick={() => exportAs("docx")}>
                  Word (.docx)
                </button>
                <button className="btn" disabled={!!busy} onClick={() => exportAs("txt")}>
                  Plain text
                </button>
              </div>
              <button
                className="link text-left text-sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(toPlainText(resume));
                    toast("Copied as plain text, ready to paste into an application form.");
                  } catch {
                    toast("Your browser blocked clipboard access.");
                  }
                }}
              >
                Copy as text for application forms
              </button>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
              <span className="text-muted">Status</span>
              <StatusSelect value={app.status} onChange={(s) => setApp((a) => setStatus(a, s))} />
            </div>
          </section>

          <section className="card space-y-3 p-4">
            <div className="flex items-baseline justify-between">
              <p className="font-semibold">Job alignment</p>
              <p className="text-sm text-muted">
                {start ? (
                  <>
                    {start.alignment} → <strong className="text-lg text-fg tabular-nums">{score.alignment}</strong>
                  </>
                ) : (
                  <strong className="text-lg text-fg">{score.alignment}</strong>
                )}
              </p>
            </div>
            <Bar label="Requirement coverage" value={score.coverage} hint={`${supported.length} of ${score.requirements.length} requirements fully backed, ${partial.length} partly`} />
            <Bar label="Evidence-backed keywords" value={score.keywords} hint="Keywords in your experience count fully; skills-list only counts half" />
            <div className="flex items-baseline justify-between border-t border-line pt-3">
              <p className="font-semibold">Resume readiness</p>
              <strong className="text-lg tabular-nums">{score.readiness}</strong>
            </div>
            <Bar label="Formatting and parsing" value={score.format} />
            <Bar label="Content quality" value={score.quality} />
            <p className="text-xs text-muted">Estimates from fixed rules, not a prediction of any employer&apos;s system.</p>
          </section>
        </div>
      </div>

      {gains.length > 0 && (
        <section className="card p-4 sm:p-5">
          <h2 className="font-semibold">Where your score could still grow</h2>
          <p className="mt-1 text-sm text-muted">
            The requirements worth the most points that aren&apos;t fully shown yet. Only act on these if they&apos;re true for you.
          </p>
          <ol className="mt-3 grid gap-2 md:grid-cols-3">
            {gains.map((g) => (
              <li key={g.requirementId} className="flex flex-col rounded-lg border border-line p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{g.text}</p>
                  <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent" title="Estimated job alignment points, from requirement coverage">
                    about +{g.points}
                  </span>
                </div>
                <p className="mt-1 flex-1 text-xs text-muted">{g.advice}</p>
                <button className="btn btn-sm btn-soft mt-2 self-start" onClick={() => act(g)}>
                  {g.action === "add-example" ? "Add an example" : "Edit experience"}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section>
          <h2 className="font-semibold">Requirements</h2>
          <ReqList title={`Supported (${supported.length})`} items={supported.map((r) => ({ text: r.text, why: r.why }))} tone="good" open={false} />
          <ReqList title={`Partly supported (${partial.length})`} items={partial.map((r) => ({ text: r.text, why: r.why }))} tone="warn" open />
          <ReqList title={`Remaining gaps (${missing.length})`} items={missing.map((r) => ({ text: r.text, why: "" }))} tone="muted" open />
          {missing.length > 0 && (
            <p className="mt-2 text-sm text-muted">
              Gaps are normal. If you do have experience with any of these,{" "}
              <button className="link" onClick={() => setApp((a) => ({ ...a, step: "story" }))}>
                add an example
              </button>
              . Otherwise, leave them out: honesty reads better than a stretch.
            </p>
          )}
        </section>

        <section className="space-y-5">
          <div>
            <h2 className="font-semibold">Things to check</h2>
            {issues.length === 0 && score.warnings.length === 0 ? (
              <p className="mt-2 text-sm text-good">✓ No formatting or content issues found.</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {score.warnings.map((w, i) => (
                  <li key={`w${i}`} className="rounded-lg bg-warn-soft px-3 py-2">
                    {w}
                  </li>
                ))}
                {issues.map((c) => (
                  <li key={c.id} className="rounded-lg bg-surface-2 px-3 py-2">
                    <p className="font-medium">
                      <span className={c.status === "fail" ? "text-bad" : "text-warn"}>{c.status === "fail" ? "●" : "◐"}</span> {c.label}
                    </p>
                    <p className="text-muted">{c.tip ?? c.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h2 className="font-semibold">Revisit a section</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {sections.map((s) => (
                <button key={s} className="btn" onClick={() => revisit(s)}>
                  {SECTION_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          {app.history.length > 1 && (
            <div>
              <h2 className="font-semibold">Your progress</h2>
              <ol className="mt-2 space-y-1 text-sm">
                {app.history.slice(-6).map((h, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="text-muted">{h.label}</span>
                    <span className="tabular-nums">{h.alignment}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {app.versions.length > 0 && (
            <div>
              <h2 className="font-semibold">Saved versions</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {app.versions.slice(0, 5).map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-3">
                    <span>
                      {v.label} <span className="text-muted">· {timeAgo(v.at)} · alignment {v.alignment}</span>
                    </span>
                    <button className="link shrink-0" onClick={() => downloadResume(v.resume, "pdf").then(({ printed }) => printed && toast(printed))}>
                      PDF
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <StepFooter onBack={onBack} backLabel="Refine">
        <a href="/app/" className="btn">
          Start another application
        </a>
      </StepFooter>
    </div>
  );
}

function ReqList({ title, items, tone, open }: { title: string; items: { text: string; why: string }[]; tone: "good" | "warn" | "muted"; open: boolean }) {
  if (!items.length) return null;
  const mark = tone === "good" ? "✓" : tone === "warn" ? "◐" : "○";
  const cls = tone === "good" ? "text-good" : tone === "warn" ? "text-warn" : "text-muted";
  return (
    <details open={open} className="mt-3">
      <summary className="cursor-pointer text-sm font-medium">{title}</summary>
      <ul className="mt-2 space-y-1.5 text-sm">
        {items.map((r, i) => (
          <li key={i} className="flex gap-2">
            <span className={cls} aria-hidden>
              {mark}
            </span>
            <span>
              {r.text}
              {r.why && <span className="block text-xs text-muted">{r.why}</span>}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
