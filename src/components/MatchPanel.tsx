"use client";

import { useState } from "react";
import type { Resume } from "@/lib/types";
import type { KeywordMatch, MatchResult } from "@/lib/keywords";
import { SAMPLE_POSTING } from "@/lib/sample";
import { startKeywordDrag } from "@/lib/dnd";
import { TARGET_GROUP } from "@/lib/tailor";
import { uid } from "@/lib/resume";
import { AutoTextarea, Empty, Field, ScoreRing, toast } from "./ui";
import { addSkill } from "./SkillGroups";

type Update = (fn: (draft: Resume) => void) => void;

const IMPORTANCE_LABEL: Record<string, string> = {
  required: "Required",
  responsibility: "Responsibility",
  mentioned: "Mentioned",
  preferred: "Nice to have",
};

export function MatchPanel({
  resume: r,
  update,
  match,
  onTailor,
}: {
  resume: Resume;
  update: Update;
  match: MatchResult | null;
  onTailor: () => void;
}) {
  const [target, setTarget] = useState<string>("");
  const [editing, setEditing] = useState(!r.job.posting);
  const targetId = r.skills.some((g) => g.id === target) ? target : (r.skills[0]?.id ?? "");

  const addToSkills = (term: string) => {
    let added = false;
    update((d) => {
      let id = targetId;
      if (!id) {
        id = uid();
        d.skills.unshift({ id, name: TARGET_GROUP, items: [] });
      }
      added = addSkill(d, id, term);
    });
    toast(added ? `Added “${term}” to skills` : `“${term}” is already in your skills`);
  };

  const ignore = (term: string) => update((d) => void d.job.ignored.push(term));

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex items-center justify-between">
          <h3 className="section-title">Target job</h3>
          {r.job.posting && (
            <button className="btn btn-ghost text-xs" onClick={() => setEditing((e) => !e)}>
              {editing ? "Hide posting" : "Edit posting"}
            </button>
          )}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Field label="Job title" value={r.job.title} onChange={(v) => update((d) => void (d.job.title = v))} placeholder="Senior Frontend Engineer" />
          <Field label="Company" value={r.job.company} onChange={(v) => update((d) => void (d.job.company = v))} />
        </div>
        {editing && (
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="label mb-0">Job posting</span>
              {!r.job.posting && (
                <button className="text-xs text-accent hover:underline" onClick={() => update((d) => void (d.job.posting = SAMPLE_POSTING))}>
                  Try a sample posting
                </button>
              )}
            </div>
            <AutoTextarea
              value={r.job.posting}
              onChange={(v) => update((d) => void (d.job.posting = v))}
              minRows={6}
              className="max-h-80 overflow-auto text-xs"
              placeholder="Paste the full job description here. Keywords are extracted instantly, in your browser."
            />
            {r.job.ignored.length > 0 && (
              <p className="mt-1 text-xs text-muted">
                Hidden keywords: {r.job.ignored.join(", ")}{" "}
                <button className="text-accent hover:underline" onClick={() => update((d) => void (d.job.ignored = []))}>
                  restore
                </button>
              </p>
            )}
          </div>
        )}
      </div>

      {!match ? (
        <Empty>Paste a job posting to see which keywords you match and which you are missing.</Empty>
      ) : (
        <>
          <div className="card flex items-center gap-4 p-4">
            <ScoreRing score={match.score} label="Keyword match" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Keyword match</p>
              <p className="text-sm text-muted">
                {match.matched.length} of {match.keywords.length} keywords, weighted by importance. Aim for 75%+.
              </p>
            </div>
            <button className="btn btn-primary shrink-0" onClick={onTailor} title="Reorder skills and bullets for this job, optionally as a new version">
              ✨ Quick tailor
            </button>
          </div>

          <div className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="section-title">Missing ({match.missing.length})</h3>
              {match.missing.length > 0 && r.skills.length > 0 && (
                <label className="flex items-center gap-1 text-xs text-muted">
                  Click adds to
                  <select className="input w-auto py-0.5 text-xs" value={targetId} onChange={(e) => setTarget(e.target.value)}>
                    {r.skills.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name || "Untitled group"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">
              Drag a keyword into your summary, a bullet, or a skill group, or click to add it to skills. Only add what you can back up
              in an interview.
            </p>
            <KeywordChips items={match.missing} kind="missing" onAdd={addToSkills} onIgnore={ignore} />
          </div>

          <div className="card p-4">
            <h3 className="section-title">Matched ({match.matched.length})</h3>
            <KeywordChips items={match.matched} kind="matched" onIgnore={ignore} />
          </div>
        </>
      )}
    </div>
  );
}

function KeywordChips({
  items,
  kind,
  onAdd,
  onIgnore,
}: {
  items: KeywordMatch[];
  kind: "missing" | "matched";
  onAdd?: (term: string) => void;
  onIgnore: (term: string) => void;
}) {
  if (!items.length) {
    return <p className="mt-2 text-sm text-muted">{kind === "missing" ? "Nothing missing. Nice work." : "No matches yet."}</p>;
  }
  const groups = ["required", "responsibility", "mentioned", "preferred"]
    .map((imp) => ({ imp, list: items.filter((k) => k.importance === imp) }))
    .filter((g) => g.list.length);
  return (
    <div className="mt-3 space-y-2.5">
      {groups.map(({ imp, list }) => (
        <div key={imp}>
          <p className="mb-1 text-[11px] font-medium tracking-wide text-muted uppercase">{IMPORTANCE_LABEL[imp]}</p>
          <div className="flex flex-wrap gap-1.5">
            {list.map((k) => (
              <span
                key={k.term}
                draggable
                onDragStart={(e) => startKeywordDrag(e, k.term)}
                onClick={() => onAdd?.(k.term)}
                title={
                  kind === "matched"
                    ? `Found in: ${k.where.join(", ")}${k.count > 1 ? ` · mentioned ${k.count}× in posting` : ""}`
                    : `Drag into your resume or click to add to skills${k.count > 1 ? ` · mentioned ${k.count}× in posting` : ""}`
                }
                className={`chip group cursor-grab active:cursor-grabbing ${
                  kind === "matched"
                    ? "border-good/40 bg-good-soft text-good"
                    : imp === "required"
                      ? "border-bad/40 bg-bad-soft text-bad"
                      : "border-warn/40 bg-warn-soft text-warn"
                }`}
              >
                {kind === "missing" && <span className="opacity-60">+</span>}
                {k.term}
                {k.count > 1 && <span className="opacity-60">×{k.count}</span>}
                {kind === "matched" && k.where.length === 1 && k.where[0] === "skills" && (
                  <span className="opacity-70" title="Only in your skills list. Back it up in a bullet.">
                    ⚠
                  </span>
                )}
                <button
                  className="-mr-1 ml-0.5 hidden opacity-50 group-hover:inline hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    onIgnore(k.term);
                  }}
                  aria-label={`Hide ${k.term}`}
                  title="Not relevant, hide it"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
