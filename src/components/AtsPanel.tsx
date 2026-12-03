"use client";

import type { AtsReport, CheckStatus } from "@/lib/ats";
import { ScoreRing } from "./ui";

const ICON: Record<CheckStatus, { icon: string; cls: string }> = {
  pass: { icon: "✓", cls: "bg-good-soft text-good" },
  warn: { icon: "!", cls: "bg-warn-soft text-warn" },
  fail: { icon: "✕", cls: "bg-bad-soft text-bad" },
};

export function AtsPanel({ report, hasPosting }: { report: AtsReport; hasPosting: boolean }) {
  const categories = [...new Set(report.checks.map((c) => c.category))];
  return (
    <div className="space-y-4">
      <div className="card flex items-center gap-4 p-4">
        <ScoreRing score={report.score} size={84} label="ATS score" />
        <div>
          <p className="text-lg font-semibold">{report.grade}</p>
          <p className="text-sm text-muted">
            {report.stats.words} words · {report.stats.bullets} bullets · {report.stats.quantified} with numbers
          </p>
          {!hasPosting && <p className="mt-1 text-xs text-warn">Add a job posting in the Match tab to include keyword scoring.</p>}
        </div>
      </div>

      {categories.map((cat) => (
        <div key={cat} className="card p-4">
          <h3 className="section-title mb-2">{cat}</h3>
          <ul className="space-y-3">
            {report.checks
              .filter((c) => c.category === cat)
              .map((c) => (
                <li key={c.id} className="flex gap-3">
                  <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${ICON[c.status].cls}`}>
                    {ICON[c.status].icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-medium">{c.label}</p>
                      <span className="shrink-0 text-xs text-muted tabular-nums">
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
      ))}

      <p className="px-1 text-xs text-muted">
        The score is a heuristic modeled on common ATS and recruiter screening: keyword coverage, parseable structure, and strong,
        quantified bullets. Real ATS products differ, so treat it as a checklist rather than a guarantee.
      </p>
    </div>
  );
}
