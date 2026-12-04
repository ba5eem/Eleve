"use client";

import { useMemo, useState } from "react";
import type { Flow } from "../useFlow";
import {
  recordScore,
  SECTION_LABEL,
  sectionAdvice,
  sectionsFor,
  suggestedSummary,
  suggestImprovement,
  type Draft,
  type Improvement,
  type ResumeSection,
} from "@/lib/engine/application";
import { rebuildDraft, setDraft } from "@/lib/engine/flow";
import { addAchievement, addSkills, addWording } from "@/lib/engine/library-ops";
import { newCredential, roleLabel } from "@/lib/engine/career";
import { canonicalSkill } from "@/lib/engine/skills";
import { uid } from "@/lib/resume";
import { Chip, StepFooter } from "../bits";
import { AutoTextarea, Field, toast } from "@/components/ui";

export function ResumeStep({ flow, onBack, onNext }: { flow: Flow; onBack: () => void; onNext: () => void }) {
  const { app, lib, job, report, score, setApp, transition } = flow;
  const [proposal, setProposal] = useState<{ section: ResumeSection; imp: Improvement } | null>(null);
  const sections = useMemo(() => (app?.draft && report ? sectionsFor(app.draft, report) : []), [app?.draft, report]);
  if (!app || !app.draft || !job || !report || !score) return <p className="text-sm text-muted">Putting your resume together…</p>;

  const draft = app.draft;
  const section = sections.includes(app.section) ? app.section : sections[0];
  const idx = sections.indexOf(section);
  const advice = sectionAdvice(section, draft, job, report, score);
  const edit = (fn: (d: Draft) => void) => {
    const d = structuredClone(draft);
    fn(d);
    setApp((a) => setDraft(a, lib, d));
  };
  const goSection = (s: ResumeSection, markDone = true) => {
    setProposal(null);
    setApp((a) => {
      const done = markDone && !a.reviewed.includes(section) ? [...a.reviewed, section] : a.reviewed;
      return recordScore({ ...a, section: s, reviewed: done }, `Reviewed ${SECTION_LABEL[section].toLowerCase()}`, score);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const next = () => (idx < sections.length - 1 ? goSection(sections[idx + 1]) : (goSection(section), onNext()));
  const back = () => (idx > 0 ? goSection(sections[idx - 1], false) : onBack());

  const improve = () => {
    const imp = suggestImprovement(section, draft, lib, app, job, report);
    if (!imp) toast("This section already makes good use of your library. To strengthen it, add examples in Build your story.");
    else setProposal({ section, imp });
  };

  return (
    <div>
      <nav aria-label="Resume sections" className="-mx-1 mb-6 flex gap-1 overflow-x-auto pb-1">
        {sections.map((s, i) => (
          <button
            key={s}
            onClick={() => goSection(s, false)}
            aria-current={s === section ? "page" : undefined}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${s === section ? "bg-fg text-bg" : app.reviewed.includes(s) ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2"}`}
          >
            {app.reviewed.includes(s) && s !== section ? "✓ " : `${i + 1}. `}
            {SECTION_LABEL[s]}
          </button>
        ))}
      </nav>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-4">
          {section === "summary" && <SummaryEditor flow={flow} draft={draft} edit={edit} />}
          {section === "experience" && <ExperienceEditor flow={flow} draft={draft} edit={edit} />}
          {section === "skills" && <SkillsEditor flow={flow} draft={draft} edit={edit} />}
          {section === "projects" && <ProjectsEditor draft={draft} edit={edit} />}
          {section === "education" && <EducationEditor flow={flow} draft={draft} edit={edit} />}

          {proposal && proposal.section === section && (
            <div className="rounded-xl border border-accent/40 bg-accent-soft/50 p-4" role="region" aria-label="Suggested change">
              <p className="font-medium">Suggested change</p>
              <p className="mt-1 text-sm text-muted">
                Job alignment {proposal.imp.before.alignment} → <strong className="text-fg">{proposal.imp.after.alignment}</strong>
                {proposal.imp.after.readiness !== proposal.imp.before.readiness && (
                  <>
                    {" "}
                    · Readiness {proposal.imp.before.readiness} → <strong className="text-fg">{proposal.imp.after.readiness}</strong>
                  </>
                )}
              </p>
              <ProposalPreview section={section} before={draft} after={proposal.imp.draft} />
              <p className="mt-2 text-xs text-muted">Uses only what&apos;s already in your career library. You can edit it afterwards.</p>
              <div className="mt-3 flex gap-2">
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setApp((a) => setDraft(a, lib, proposal.imp.draft, `Improved ${SECTION_LABEL[section].toLowerCase()}`));
                    setProposal(null);
                  }}
                >
                  Apply
                </button>
                <button className="btn btn-ghost" onClick={() => setProposal(null)}>
                  Keep mine
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-4 text-sm">
          {advice.strengths.length > 0 && (
            <div>
              <p className="label">What&apos;s working</p>
              <ul className="space-y-1.5">
                {advice.strengths.map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-good" aria-hidden>
                      ✓
                    </span>
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {advice.suggestions.length > 0 && (
            <div>
              <p className="label">Ideas to improve</p>
              <ul className="space-y-1.5">
                {advice.suggestions.map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-accent" aria-hidden>
                      →
                    </span>
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {advice.requirements.length > 0 && (
            <div>
              <p className="label">Not fully covered yet</p>
              <ul className="list-disc space-y-1 pl-4 text-muted">
                {advice.requirements.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          <button className="btn w-full" onClick={improve}>
            Suggest an improvement
          </button>
        </aside>
      </div>

      <StepFooter onBack={back} backLabel={idx > 0 ? SECTION_LABEL[sections[idx - 1]] : "Story"}>
        <button
          className="btn btn-ghost text-sm"
          onClick={() => {
            if (window.confirm("Rebuild this resume from your career library? Your edits on this application will be replaced.")) transition((s) => ({ ...s, app: rebuildDraft(s.app, s.lib) }));
          }}
        >
          Rebuild from library
        </button>
        <button className="btn btn-primary btn-lg" onClick={next}>
          {idx < sections.length - 1 ? `Continue: ${SECTION_LABEL[sections[idx + 1]]} →` : "Review my resume →"}
        </button>
      </StepFooter>
    </div>
  );
}

type EditorProps = { flow: Flow; draft: Draft; edit: (fn: (d: Draft) => void) => void };

function ProposalPreview({ section, before, after }: { section: ResumeSection; before: Draft; after: Draft }) {
  if (section === "summary") return <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-sm">{after.summary}</p>;
  if (section === "skills") return <p className="mt-3 text-sm">New order: {after.skills.slice(0, 10).join(", ")}{after.skills.length > 10 ? "…" : ""}</p>;
  if (section === "experience") {
    const added = after.roles.reduce((n, r, i) => n + r.bullets.filter((b) => !before.roles[i]?.bullets.some((x) => x.sourceId === b.sourceId)).length, 0);
    return <p className="mt-3 text-sm">Puts your most relevant achievements first{added ? ` and adds ${added} relevant achievement${added > 1 ? "s" : ""} from your library` : ""}.</p>;
  }
  if (section === "projects") return <p className="mt-3 text-sm">Includes: {after.projects.filter((p) => p.include).map((p) => p.name).join(", ")}</p>;
  return <p className="mt-3 text-sm">Includes all your education and certifications.</p>;
}

function SummaryEditor({ flow, draft, edit }: EditorProps) {
  const { lib, job, report, app } = flow;
  const suggestion = useMemo(() => (job && report ? suggestedSummary(lib, job, report) : ""), [lib, job, report]);
  const saved = lib.summaries.filter((s) => s.text !== draft.summary);
  return (
    <div className="card space-y-4 p-5">
      <Field label="Headline" value={draft.headline} onChange={(v) => edit((d) => void (d.headline = v))} placeholder="e.g. Senior Software Engineer" />
      {app?.job.title && draft.headline.trim().toLowerCase() !== app.job.title.trim().toLowerCase() && (
        <p className="-mt-2 text-xs text-muted">
          Applying as {app.job.title}?{" "}
          <button className="link" onClick={() => edit((d) => void (d.headline = app.job.title))}>
            Use the job title
          </button>{" "}
          only if it honestly describes you.
        </p>
      )}
      <label className="block">
        <span className="label">Professional summary</span>
        <AutoTextarea value={draft.summary} onChange={(v) => edit((d) => void (d.summary = v))} minRows={4} placeholder="Two or three sentences: who you are, your experience, and what you're strongest at." />
      </label>
      {(suggestion && suggestion !== draft.summary) || saved.length ? (
        <details>
          <summary className="cursor-pointer text-sm text-accent">Other versions you can use</summary>
          <ul className="mt-2 space-y-2 text-sm">
            {suggestion && suggestion !== draft.summary && (
              <Alt label="Built from your experience" text={suggestion} onUse={() => edit((d) => void (d.summary = suggestion))} />
            )}
            {saved.map((s) => (
              <Alt key={s.id} label={s.label ? `Saved · ${s.label}` : "Saved summary"} text={s.text} onUse={() => edit((d) => void (d.summary = s.text))} />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function Alt({ label, text, onUse }: { label: string; text: string; onUse: () => void }) {
  return (
    <li className="rounded-lg border border-line px-3 py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1">{text}</p>
      <button className="btn btn-sm btn-soft mt-2" onClick={onUse}>
        Use this
      </button>
    </li>
  );
}

function ExperienceEditor({ flow, draft, edit }: EditorProps) {
  const { report, lib, app, changeLibrary } = flow;
  if (!draft.roles.length) return <p className="card p-5 text-sm text-muted">No roles in your career library yet. Add them from Career library, or use Build your story to add examples.</p>;
  return (
    <div className="space-y-4">
      {draft.roles.map((r, ri) => {
        const libRole = lib.roles.find((x) => x.id === r.roleId);
        const used = new Set(r.bullets.map((b) => b.sourceId));
        const relevant = (report?.achievements ?? []).filter((a) => a.located.owner.kind === "role" && a.located.owner.role.id === r.roleId && !used.has(a.located.achievement.id));
        const others = (libRole?.achievements ?? []).filter((a) => !used.has(a.id) && !relevant.some((x) => x.located.achievement.id === a.id));
        return (
          <section key={r.roleId} className={`card p-4 ${r.include ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{roleLabel(r)}</p>
                <p className="text-xs text-muted">{[r.start, r.end].filter(Boolean).join(" – ")}</p>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input type="checkbox" className="accent-[var(--accent)]" checked={r.include} onChange={(e) => edit((d) => void (d.roles[ri].include = e.target.checked))} />
                Include
              </label>
            </div>
            {r.include && (
              <>
                <ul className="mt-3 space-y-2">
                  {r.bullets.map((b, bi) => {
                    const original = libRole?.achievements.find((a) => a.id === b.sourceId);
                    const reworded = original && original.text !== b.text && !original.variants.some((v) => v.text === b.text);
                    return (
                      <li key={b.id} className="group flex gap-2">
                        <span className="pt-2 text-muted" aria-hidden>
                          •
                        </span>
                        <div className="min-w-0 flex-1">
                          <AutoTextarea value={b.text} onChange={(v) => edit((d) => void (d.roles[ri].bullets[bi].text = v))} aria-label={`Bullet ${bi + 1} for ${roleLabel(r)}`} />
                          {reworded && app && (
                            <button className="link mt-0.5 text-xs" onClick={() => { changeLibrary((l) => addWording(l, original.id, b.text, app.id)); toast("Saved this wording next to the original in your library."); }}>
                              Save this wording to my library
                            </button>
                          )}
                          {!b.sourceId && b.text.trim().length > 10 && (
                            <button
                              className="link mt-0.5 text-xs"
                              onClick={() => {
                                let newId = "";
                                changeLibrary((l) => {
                                  const res = addAchievement(l, { kind: "role", id: r.roleId }, b.text, "application");
                                  newId = res.achievement.id;
                                  return res.library;
                                });
                                edit((d) => void (d.roles[ri].bullets[bi].sourceId = newId));
                                toast("Saved to your career library.");
                              }}
                            >
                              Save to my career library
                            </button>
                          )}
                        </div>
                        <div className="flex shrink-0 items-start opacity-60 group-focus-within:opacity-100 group-hover:opacity-100">
                          <button className="btn-icon" disabled={bi === 0} aria-label="Move up" onClick={() => edit((d) => { const x = d.roles[ri].bullets; [x[bi - 1], x[bi]] = [x[bi], x[bi - 1]]; })}>
                            ↑
                          </button>
                          <button className="btn-icon" disabled={bi === r.bullets.length - 1} aria-label="Move down" onClick={() => edit((d) => { const x = d.roles[ri].bullets; [x[bi + 1], x[bi]] = [x[bi], x[bi + 1]]; })}>
                            ↓
                          </button>
                          <button className="btn-icon" aria-label="Remove bullet" onClick={() => edit((d) => void d.roles[ri].bullets.splice(bi, 1))}>
                            ✕
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-3 flex flex-wrap gap-3 text-sm">
                  <button className="link" onClick={() => edit((d) => void d.roles[ri].bullets.push({ id: uid(), text: "" }))}>
                    + Write a new bullet
                  </button>
                </div>
                {(relevant.length > 0 || others.length > 0) && (
                  <details className="mt-3" open={relevant.length > 0}>
                    <summary className="cursor-pointer text-sm text-muted">
                      {relevant.length ? `${relevant.length} more relevant achievement${relevant.length > 1 ? "s" : ""} from your library` : `${others.length} other achievement${others.length > 1 ? "s" : ""} from this role`}
                    </summary>
                    <ul className="mt-2 space-y-2 text-sm">
                      {[...relevant.map((a) => ({ id: a.located.achievement.id, text: a.located.achievement.text, why: a.reasons[0] })), ...others.map((a) => ({ id: a.id, text: a.text, why: "" }))].map((a) => (
                        <li key={a.id} className="flex items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                          <span>
                            {a.text}
                            {a.why && <span className="mt-0.5 block text-xs text-muted">{a.why}</span>}
                          </span>
                          <button className="link shrink-0" onClick={() => edit((d) => void d.roles[ri].bullets.push({ id: uid(), text: a.text, sourceId: a.id }))}>
                            + Add
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

function SkillsEditor({ flow, draft, edit }: EditorProps) {
  const { report, job, lib, changeLibrary } = flow;
  const [input, setInput] = useState("");
  const jobSkills = new Set([...(job?.requiredSkills ?? []), ...(job?.preferredSkills ?? [])].map((s) => s.toLowerCase()));
  const has = (s: string) => draft.skills.some((d) => canonicalSkill(d).toLowerCase() === s.toLowerCase());
  const evidenced = (report?.matchingSkills ?? []).filter((s) => !has(s));
  const others = lib.skills.filter((s) => !has(s) && !evidenced.includes(s));
  const add = (s: string) => {
    const c = canonicalSkill(s);
    if (!c || has(c)) return;
    edit((d) => void d.skills.push(c));
    if (!lib.skills.some((x) => x.toLowerCase() === c.toLowerCase())) changeLibrary((l) => addSkills(l, [c]));
  };
  return (
    <div className="card space-y-4 p-5">
      <div>
        <p className="label">Skills on this resume (job-relevant ones are highlighted)</p>
        <div className="flex flex-wrap gap-1.5">
          {draft.skills.map((s, i) => (
            <span key={s} className="inline-flex items-center">
              <Chip tone={jobSkills.has(canonicalSkill(s).toLowerCase()) ? "good" : "neutral"} onRemove={() => edit((d) => void d.skills.splice(i, 1))} removeLabel={`Remove ${s}`}>
                {i > 0 && (
                  <button className="-ml-1 mr-0.5 opacity-60 hover:opacity-100" aria-label={`Move ${s} earlier`} title="Move earlier" onClick={() => edit((d) => { [d.skills[i - 1], d.skills[i]] = [d.skills[i], d.skills[i - 1]]; })}>
                    ←
                  </button>
                )}
                {s}
              </Chip>
            </span>
          ))}
        </div>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add(input);
          setInput("");
        }}
      >
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Add a skill you have" aria-label="Add a skill" />
        <button className="btn" disabled={!input.trim()}>
          Add
        </button>
      </form>
      {evidenced.length > 0 && (
        <div>
          <p className="label">You have experience with these (from your achievements)</p>
          <div className="flex flex-wrap gap-1.5">
            {evidenced.map((s) => (
              <button key={s} className="chip border-accent/30 bg-accent-soft text-accent" onClick={() => add(s)}>
                + {s}
              </button>
            ))}
          </div>
        </div>
      )}
      {others.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-muted">Other skills in your library ({others.length})</summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {others.map((s) => (
              <button key={s} className="chip border-line bg-surface-2" onClick={() => add(s)}>
                + {s}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function ProjectsEditor({ draft, edit }: Omit<EditorProps, "flow">) {
  if (!draft.projects.length) return <p className="card p-5 text-sm text-muted">No projects in your career library. That&apos;s fine: this section is optional. You can add projects from Career library.</p>;
  return (
    <div className="space-y-3">
      {draft.projects.map((p, i) => (
        <section key={p.projectId} className={`card p-4 ${p.include ? "" : "opacity-70"}`}>
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold">{p.name}</p>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" className="accent-[var(--accent)]" checked={p.include} onChange={(e) => edit((d) => void (d.projects[i].include = e.target.checked))} />
              Include
            </label>
          </div>
          {p.include && (
            <label className="mt-2 block">
              <span className="label">One line about it</span>
              <AutoTextarea value={p.description} onChange={(v) => edit((d) => void (d.projects[i].description = v))} />
            </label>
          )}
        </section>
      ))}
    </div>
  );
}

function EducationEditor({ flow, draft, edit }: EditorProps) {
  const { changeLibrary } = flow;
  const [kind, setKind] = useState<"education" | "certification">("education");
  const [title, setTitle] = useState("");
  const [org, setOrg] = useState("");
  const [year, setYear] = useState("");
  return (
    <div className="card space-y-4 p-5">
      {draft.credentials.length ? (
        <ul className="space-y-2">
          {draft.credentials.map((c, i) => (
            <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{c.title}</span>
                <span className="text-muted">{[c.org, c.year].filter(Boolean).length ? ` · ${[c.org, c.year].filter(Boolean).join(", ")}` : ""}</span>
                <span className="ml-2 text-xs text-muted">{c.kind === "education" ? "Education" : "Certification"}</span>
              </span>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input type="checkbox" className="accent-[var(--accent)]" checked={c.include} onChange={(e) => edit((d) => void (d.credentials[i].include = e.target.checked))} />
                Include
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nothing here yet. Add education or certifications if you have them.</p>
      )}
      <details>
        <summary className="cursor-pointer text-sm text-accent">+ Add education or a certification</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">Type</span>
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="education">Education</option>
              <option value="certification">Certification</option>
            </select>
          </label>
          <Field label={kind === "education" ? "Degree or course" : "Certification"} value={title} onChange={setTitle} />
          <Field label={kind === "education" ? "School" : "Issued by"} value={org} onChange={setOrg} />
          <Field label="Year" value={year} onChange={setYear} />
        </div>
        <button
          className="btn btn-primary mt-3"
          disabled={!title.trim()}
          onClick={() => {
            const c = newCredential(kind, title, org, year);
            changeLibrary((l) => ({ ...l, credentials: [...l.credentials, c] }));
            edit((d) => void d.credentials.push({ ...c, include: true }));
            setTitle("");
            setOrg("");
            setYear("");
            toast("Added and saved to your career library.");
          }}
        >
          Add
        </button>
      </details>
    </div>
  );
}
