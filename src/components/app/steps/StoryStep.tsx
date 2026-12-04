"use client";

import { useMemo, useState } from "react";
import type { Flow } from "../useFlow";
import { storyQuestions, type Question } from "@/lib/engine/application";
import { answerWithNew, confirmEvidence, skipRequirement, unskipRequirement } from "@/lib/engine/flow";
import { findSimilarAchievements, roleLabel } from "@/lib/engine/career";
import type { Target } from "@/lib/engine/library-ops";
import { hasNumber } from "@/lib/engine/text";
import { skillsIn } from "@/lib/engine/skills";
import { StepFooter } from "../bits";
import { toast } from "@/components/ui";

const KIND_LABEL = { required: "Required", responsibility: "Part of the role", preferred: "Nice to have" } as const;

export function StoryStep({ flow, onBack, onNext }: { flow: Flow; onBack: () => void; onNext: () => void }) {
  const { app, lib, report, job, setApp, transition } = flow;
  const questions = useMemo(() => (app && report ? storyQuestions(app, lib, report, 12) : []), [app, lib, report]);
  if (!app || !report || !job) return null;

  const skipped = report.requirements.filter((m) => app.skipped.includes(m.requirement.id));
  const answered = report.requirements.filter((m) => (app.confirmed[m.requirement.id] ?? []).length > 0);
  const total = questions.length + skipped.length + answered.filter((m) => m.coverage === "strong").length;
  const q = questions[0];

  return (
    <div className="space-y-6">
      {q ? (
        <>
          <p className="text-muted">
            A few quick questions about what the employer is looking for. Answer what you can and skip the rest. We&apos;ll never add anything you didn&apos;t tell us.
          </p>
          <QuestionCard
            key={q.requirementId}
            q={q}
            index={total - questions.length + 1}
            total={Math.max(total, 1)}
            flow={flow}
            onUse={(id) => {
              setApp((a) => confirmEvidence(a, q.requirementId, id));
              toast("Got it. That example now supports this requirement.");
            }}
            onAdd={(text, target, save, skills) => {
              transition((s) => answerWithNew(s, q.requirementId, text, target, { saveToLibrary: save, skills, addSkillsToLibrary: save }));
              toast(save ? "Added to this application and saved to your career library." : "Added to this application only.");
            }}
            onSkip={() => setApp((a) => skipRequirement(a, q.requirementId))}
          />
          <p className="text-sm text-muted">
            {questions.length - 1 > 0 ? `${questions.length - 1} more after this.` : "This is the last one."}{" "}
            <button className="link" onClick={onNext}>
              Skip the rest and build my resume
            </button>
          </p>
        </>
      ) : (
        <div className="card p-6">
          <h2 className="text-lg font-semibold">Your story is ready</h2>
          <p className="mt-2 text-muted">
            {report.requirements.filter((m) => m.coverage === "strong").length} of {report.requirements.length} requirements are now backed by examples from your experience.
            {answered.length > 0 && ` You confirmed or added examples for ${answered.length}.`} Next, we&apos;ll put your resume together and polish it section by section.
          </p>
        </div>
      )}

      {skipped.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">
            {skipped.length} skipped requirement{skipped.length === 1 ? "" : "s"}
          </summary>
          <ul className="mt-2 space-y-2">
            {skipped.map((m) => (
              <li key={m.requirement.id} className="flex items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                <span>{m.requirement.text}</span>
                <button className="link shrink-0" onClick={() => setApp((a) => unskipRequirement(a, m.requirement.id))}>
                  Answer now
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <StepFooter onBack={onBack} backLabel="Matches">
        <button className={`btn btn-lg ${q ? "" : "btn-primary"}`} onClick={onNext}>
          Build my resume →
        </button>
      </StepFooter>
    </div>
  );
}

function QuestionCard({
  q,
  index,
  total,
  flow,
  onUse,
  onAdd,
  onSkip,
}: {
  q: Question;
  index: number;
  total: number;
  flow: Flow;
  onUse: (id: string) => void;
  onAdd: (text: string, target: Target, save: boolean, skills: string[]) => void;
  onSkip: () => void;
}) {
  const { rawLibrary } = flow;
  const [text, setText] = useState("");
  const [targetKey, setTargetKey] = useState(rawLibrary.roles[0] ? `role:${rawLibrary.roles[0].id}` : "loose");
  const [save, setSave] = useState(true);
  const [writing, setWriting] = useState(q.suggestions.length === 0);
  const [dupOk, setDupOk] = useState(false);

  const dup = useMemo(() => (text.trim().length > 20 ? findSimilarAchievements(rawLibrary, text)[0] : undefined), [rawLibrary, text]);
  const mentioned = skillsIn(text).filter((s) => q.skills.includes(s));
  const target: Target = targetKey === "loose" ? { kind: "loose" } : targetKey.startsWith("role:") ? { kind: "role", id: targetKey.slice(5) } : { kind: "project", id: targetKey.slice(8) };
  const words = text.trim().split(/\s+/).filter(Boolean).length;

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="q-prompt">
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="pill bg-surface-2">{KIND_LABEL[q.kind]}</span>
        <span>
          Question {Math.min(index, total)} of {total}
        </span>
      </div>
      <h2 id="q-prompt" className="mt-3 text-lg leading-snug font-semibold">
        {q.prompt}
      </h2>
      <p className="mt-2 text-sm text-muted">{q.hint}</p>

      {q.suggestions.length > 0 && (
        <div className="mt-5">
          <p className="label">From your career library</p>
          <ul className="space-y-2">
            {q.suggestions.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2.5 text-sm sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p>{s.text}</p>
                  <p className="mt-1 text-xs text-muted">
                    {s.where} · {s.reason}
                  </p>
                </div>
                <button className="btn btn-soft shrink-0" onClick={() => onUse(s.id)}>
                  Use this
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5">
        {!writing ? (
          <button className="link text-sm" onClick={() => setWriting(true)}>
            + Write a new example
          </button>
        ) : (
          <div className="space-y-3">
            <label className="block">
              <span className="label">Your example</span>
              <textarea
                className="input min-h-28 text-base leading-relaxed sm:text-sm"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setDupOk(false);
                }}
                placeholder="e.g. Set up automated deployments with GitHub Actions for 6 services, cutting release time from a day to 20 minutes."
                autoFocus={q.suggestions.length === 0}
              />
            </label>
            {words >= 6 && !hasNumber(text) && <p className="text-xs text-muted">Tip: a number makes it stronger, if you have one (how many, how much, how fast).</p>}
            {mentioned.length > 0 && <p className="text-xs text-good">This mentions {mentioned.join(", ")}.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Where did you do this?</span>
                <select className="input" value={targetKey} onChange={(e) => setTargetKey(e.target.value)}>
                  {rawLibrary.roles.map((r) => (
                    <option key={r.id} value={`role:${r.id}`}>
                      {roleLabel(r)}
                    </option>
                  ))}
                  {rawLibrary.projects.map((p) => (
                    <option key={p.id} value={`project:${p.id}`}>
                      {p.name} (project)
                    </option>
                  ))}
                  <option value="loose">Somewhere else (volunteering, study, side work)</option>
                </select>
              </label>
              <label className="flex items-start gap-2 self-end pb-1.5 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={save} onChange={(e) => setSave(e.target.checked)} />
                <span>Save to my career library for future applications</span>
              </label>
            </div>
            {dup && !dupOk && (
              <div className="rounded-lg bg-warn-soft px-3 py-2 text-sm" role="status">
                <p>This looks like something already in your library:</p>
                <p className="mt-1 italic">“{dup.located.achievement.text}”</p>
                <div className="mt-2 flex gap-3">
                  <button className="link" onClick={() => onUse(dup.located.achievement.id)}>
                    Use that one
                  </button>
                  <button className="link" onClick={() => setDupOk(true)}>
                    Mine is different
                  </button>
                </div>
              </div>
            )}
            <button className="btn btn-primary" disabled={words < 4 || (!!dup && !dupOk)} onClick={() => onAdd(text, target, save, mentioned.length ? mentioned : [])}>
              Add this example
            </button>
          </div>
        )}
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <button className="text-sm text-muted hover:text-fg hover:underline" onClick={onSkip}>
          I don&apos;t have this. Skip for now
        </button>
      </div>
    </section>
  );
}
