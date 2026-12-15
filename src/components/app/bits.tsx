"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { STATUSES, STEPS, stepIndex, type AppStatus, type Step } from "@/lib/engine/application";
import type { Coverage, Strength } from "@/lib/engine/match";
import type { ScoreChange } from "@/lib/engine/score";

export function Stepper({ step, furthest, onGo }: { step: Step; furthest: Step; onGo: (s: Step) => void }) {
  const cur = stepIndex(step);
  const max = stepIndex(furthest);
  return (
    <nav aria-label="Application steps">
      <ol className="flex items-center gap-1 sm:gap-2">
        {STEPS.map((s, i) => {
          const reachable = i <= max;
          const state = i === cur ? "current" : i < cur || i <= max ? "done" : "todo";
          return (
            <li key={s.id} className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
              <button
                type="button"
                disabled={!reachable}
                onClick={() => onGo(s.id)}
                aria-current={i === cur ? "step" : undefined}
                className={`flex min-w-0 items-center gap-2 rounded-full py-1 pr-2 pl-1 text-sm transition ${reachable ? "hover:bg-surface-2" : "cursor-default opacity-60"}`}
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                    state === "current" ? "bg-accent text-on-accent" : state === "done" ? "bg-accent-soft text-accent" : "border border-line text-muted"
                  }`}
                >
                  {state === "done" && i !== cur ? "✓" : i + 1}
                </span>
                <span className={`hidden truncate md:inline ${i === cur ? "font-semibold text-fg" : "text-muted"}`}>{s.label}</span>
              </button>
              {i < STEPS.length - 1 && <span className={`h-px min-w-2 flex-1 ${i < max ? "bg-accent/40" : "bg-line"}`} aria-hidden />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const tone = (n: number) => (n >= 75 ? "text-good" : n >= 50 ? "text-warn" : "text-bad");
const barTone = (n: number) => (n >= 75 ? "bg-good" : n >= 50 ? "bg-warn" : "bg-bad");

export function Bar({ value, label, hint }: { value: number; label: string; hint?: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-fg">{label}</span>
        <span className="font-semibold tabular-nums">{value}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={label}>
        <div className={`h-full rounded-full ${barTone(value)} transition-[width] duration-500`} style={{ width: `${value}%` }} />
      </div>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Headline progress: job alignment now vs at the start, plus resume readiness. */
export function Meter({
  alignment,
  readiness,
  start,
  change,
  compact = false,
  onExplain,
}: {
  alignment: number | null;
  readiness: number | null;
  start: number | null;
  change?: ScoreChange | null;
  compact?: boolean;
  onExplain?: () => void;
}) {
  const [pop, setPop] = useState(false);
  const prev = useRef(alignment);
  useEffect(() => {
    if (alignment != null && prev.current != null && alignment > prev.current) {
      setPop(true);
      const t = setTimeout(() => setPop(false), 500);
      prev.current = alignment;
      return () => clearTimeout(t);
    }
    prev.current = alignment;
  }, [alignment]);
  const delta = alignment != null && start != null ? alignment - start : null;
  if (compact) {
    return (
      <div className="flex items-center gap-3 text-sm" aria-live="polite">
        <span className="text-muted">Job alignment</span>
        <span className={`text-lg font-semibold tabular-nums ${alignment != null ? tone(alignment) : "text-muted"} ${pop ? "rt-pop" : ""}`}>{alignment ?? "–"}</span>
        {delta != null && delta !== 0 && <span className={`pill ${delta > 0 ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`}>{delta > 0 ? `+${delta}` : delta} since start</span>}
        {readiness != null && <span className="hidden text-muted sm:inline">· Readiness {readiness}</span>}
      </div>
    );
  }
  return (
    <div className="card p-4" aria-live="polite">
      <div className="flex items-end justify-between">
        <div>
          <p className="eyebrow">Job alignment</p>
          <p className={`mt-1 text-4xl font-semibold tabular-nums ${alignment != null ? tone(alignment) : "text-muted"} ${pop ? "rt-pop" : ""}`}>{alignment ?? "–"}</p>
        </div>
        {start != null && start !== alignment && (
          <div className="text-right text-sm text-muted">
            <p>Started at {start}</p>
            {delta != null && delta !== 0 && <p className={delta > 0 ? "font-medium text-good" : "font-medium text-bad"}>{delta > 0 ? `+${delta}` : delta}</p>}
          </div>
        )}
      </div>
      {readiness != null && <p className="mt-2 text-sm text-muted">Resume readiness <span className="font-semibold text-fg tabular-nums">{readiness}</span></p>}
      {change && change.reasons.length > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-xs font-medium text-muted">What changed</p>
          <ul className="mt-1 space-y-1 text-sm">
            {change.reasons.slice(0, 4).map((r, i) => (
              <li key={i} className="flex gap-1.5">
                <span className={r.direction === "up" ? "text-good" : "text-bad"} aria-hidden>
                  {r.direction === "up" ? "▲" : "▼"}
                </span>
                <span>{r.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {onExplain && (
        <button className="link mt-3 text-xs" onClick={onExplain}>
          How is this calculated?
        </button>
      )}
    </div>
  );
}

export function ScoreExplainer() {
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      <p>Both numbers are estimates computed by fixed, published rules on your device. They are not a prediction of how an employer or an applicant tracking system will rank you.</p>
      <p>
        <strong>Job alignment</strong> combines <em>requirement coverage</em> (65%): how many of the job&apos;s requirements your resume backs with real content, with required items counting
        three times as much as nice-to-haves; and <em>evidence-backed keywords</em> (35%): posting keywords that appear in your summary or experience count fully, keywords only in your skills list count half.
      </p>
      <p>
        <strong>Resume readiness</strong> combines <em>formatting</em> (contact details, standard sections, consistent dates, plain characters) and <em>content quality</em> (summary length, measurable
        results, action verbs, no filler phrases), 50% each.
      </p>
      <p>Repeating a keyword never adds points. You can continue at any score.</p>
    </div>
  );
}

/** One color per status, for the small dots beside names. */
export const STATUS_DOT: Record<AppStatus, string> = {
  saved: "bg-muted",
  applied: "bg-accent",
  interviewing: "bg-tangerine",
  offer: "bg-good",
  rejected: "bg-bad",
  withdrawn: "bg-line",
};

export function StatusPill({ status }: { status: AppStatus }) {
  const cls: Record<AppStatus, string> = {
    saved: "bg-surface-2 text-muted",
    applied: "bg-accent-soft text-accent",
    interviewing: "bg-warn-soft text-warn",
    offer: "bg-good-soft text-good",
    rejected: "bg-surface-2 text-muted",
    withdrawn: "bg-surface-2 text-muted",
  };
  return <span className={`pill ${cls[status]}`}>{STATUSES.find((s) => s.id === status)?.label}</span>;
}

export function StatusSelect({ value, onChange, label = "Application status", className = "" }: { value: AppStatus; onChange: (s: AppStatus) => void; label?: string; className?: string }) {
  return (
    <select className={`input w-auto ${className}`} value={value} onChange={(e) => onChange(e.target.value as AppStatus)} aria-label={label}>
      {STATUSES.map((s) => (
        <option key={s.id} value={s.id}>
          {s.label}
        </option>
      ))}
    </select>
  );
}

export const COVERAGE_LABEL: Record<Coverage, string> = { strong: "Backed by your experience", partial: "Could use an example", gap: "Not covered yet" };

export function CoverageDot({ coverage }: { coverage: Coverage }) {
  const cls = coverage === "strong" ? "bg-good" : coverage === "partial" ? "bg-warn" : "bg-line border border-muted/40";
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${cls}`} aria-hidden />;
}

export const STRENGTH_LABEL: Record<Strength, string> = { exact: "Direct match", similar: "Similar work", related: "Related skill", listed: "Listed skill" };

export function StrengthTag({ strength }: { strength: Strength }) {
  const cls = strength === "exact" ? "bg-good-soft text-good" : strength === "similar" ? "bg-accent-soft text-accent" : "bg-warn-soft text-warn";
  return <span className={`pill ${cls}`}>{STRENGTH_LABEL[strength]}</span>;
}

export function Chip({ children, tone = "neutral", onRemove, removeLabel }: { children: React.ReactNode; tone?: "good" | "warn" | "neutral" | "accent"; onRemove?: () => void; removeLabel?: string }) {
  const cls = { good: "border-good/30 bg-good-soft text-good", warn: "border-warn/30 bg-warn-soft text-warn", neutral: "border-line bg-surface-2 text-fg", accent: "border-accent/30 bg-accent-soft text-accent" }[tone];
  return (
    <span className={`chip ${cls}`}>
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} className="-my-1 -mr-2 ml-0 grid h-6 w-6 shrink-0 place-items-center rounded-full opacity-70 hover:bg-fg/10 hover:opacity-100" aria-label={removeLabel ?? "Remove"}>
          ×
        </button>
      )}
    </span>
  );
}

export function NotFound({ what }: { what: string }) {
  return (
    <div className="card mx-auto max-w-md p-6 text-center">
      <p className="font-medium">{what} not found</p>
      <p className="mt-1 text-sm text-muted">It may have been deleted, or it was created in another browser.</p>
      <Link href="/app/" className="btn mt-4">
        Back to home
      </Link>
    </div>
  );
}

export function timeAgo(ts: number) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  if (m < 10080) return `${Math.round(m / 1440)} d ago`;
  return new Date(ts).toLocaleDateString();
}

/** A short date, with how long ago while it's recent: "Dec 5, 2 d ago". */
export function shortDate(at: number, now = Date.now()): string {
  const d = new Date(at);
  const date = d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
  return now - at < 7 * 86_400_000 ? `${date}, ${timeAgo(at)}` : date;
}

export function StepFooter({ onBack, backLabel = "Back", children }: { onBack?: () => void; backLabel?: string; children: React.ReactNode }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
      {onBack ? (
        <button className="btn btn-ghost" onClick={onBack}>
          ← {backLabel}
        </button>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
