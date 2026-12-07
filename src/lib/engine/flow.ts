import { uid } from "../resume.ts";
import { newAchievement, type CareerLibrary } from "./career.ts";
import {
  analyze,
  baselineDraft,
  buildDraft,
  match,
  recordScore,
  scoreDraft,
  type Application,
  type Draft,
  type Extra,
} from "./application.ts";
import { addAchievement, addSkills, addSummary, markUsed, type Target } from "./library-ops.ts";
import { scoreResume } from "./score.ts";
import { draftToResume, setStatus } from "./application.ts";

/**
 * The guided workflow as pure state transitions on (application, library).
 * The web app and the iPhone app both call these, so the rules are the same
 * everywhere and covered by the same tests.
 */

export interface FlowState {
  app: Application;
  lib: CareerLibrary;
}

/** Examples the user added for this application only (not saved to the library). */
export function extrasOf(app: Application): Extra[] {
  return app.extras ?? [];
}

/**
 * The library as this application sees it: the real library plus any
 * examples the user chose to keep only for this application.
 */
export function effectiveLibrary(app: Application, lib: CareerLibrary): CareerLibrary {
  const extras = extrasOf(app);
  if (!extras.length) return lib;
  const out = structuredClone(lib);
  for (const x of extras) {
    const a = { ...newAchievement(x.text, "application"), id: x.id };
    const role = x.target.kind === "role" ? out.roles.find((r) => r.id === (x.target as { id: string }).id) : undefined;
    const project = x.target.kind === "project" ? out.projects.find((p) => p.id === (x.target as { id: string }).id) : undefined;
    if (role) role.achievements.unshift(a);
    else if (project) project.achievements.unshift(a);
    else out.loose.unshift(a);
  }
  return out;
}

const touch = (app: Application): Application => ({ ...app, updatedAt: Date.now() });

/** Score of the user's library as-is against this job (the starting point). */
export function ensureBaseline(app: Application, lib: CareerLibrary): Application {
  if (app.baseline) return app;
  const job = analyze(app);
  const s = scoreResume(draftToResume(baselineDraft(lib), lib, app), job);
  return recordScore({ ...app, baseline: { alignment: s.alignment, readiness: s.readiness } }, "Your starting point", s);
}

export function confirmEvidence(app: Application, requirementId: string, evidenceId: string): Application {
  const cur = app.confirmed[requirementId] ?? [];
  if (cur.includes(evidenceId)) return app;
  return touch({ ...app, confirmed: { ...app.confirmed, [requirementId]: [...cur, evidenceId] }, rejected: app.rejected.filter((x) => x !== evidenceId), skipped: app.skipped.filter((x) => x !== requirementId) });
}

export function unconfirmEvidence(app: Application, requirementId: string, evidenceId: string): Application {
  return touch({ ...app, confirmed: { ...app.confirmed, [requirementId]: (app.confirmed[requirementId] ?? []).filter((x) => x !== evidenceId) } });
}

export function rejectEvidence(app: Application, evidenceId: string): Application {
  if (app.rejected.includes(evidenceId)) return app;
  const confirmed = Object.fromEntries(Object.entries(app.confirmed).map(([k, v]) => [k, v.filter((x) => x !== evidenceId)]));
  return touch({ ...app, rejected: [...app.rejected, evidenceId], confirmed });
}

export function restoreEvidence(app: Application, evidenceId: string): Application {
  return touch({ ...app, rejected: app.rejected.filter((x) => x !== evidenceId) });
}

export function skipRequirement(app: Application, requirementId: string): Application {
  return app.skipped.includes(requirementId) ? app : touch({ ...app, skipped: [...app.skipped, requirementId] });
}

export function unskipRequirement(app: Application, requirementId: string): Application {
  return touch({ ...app, skipped: app.skipped.filter((x) => x !== requirementId) });
}

/**
 * The user answered a question with a new example. By default it's saved to
 * the career library for future applications; `saveToLibrary: false` keeps
 * it only in this application.
 */
export function answerWithNew(
  s: FlowState,
  requirementId: string,
  text: string,
  target: Target,
  opts: { saveToLibrary: boolean; skills?: string[]; addSkillsToLibrary?: boolean },
): FlowState & { achievementId: string } {
  if (opts.saveToLibrary) {
    const { library, achievement } = addAchievement(s.lib, target, text, "application", opts.skills ?? []);
    let lib = library;
    if (opts.addSkillsToLibrary && opts.skills?.length) lib = addSkills(lib, achievement.skills.filter((k) => opts.skills!.includes(k)));
    const app = confirmEvidence(s.app, requirementId, achievement.id);
    return { app: syncDraft(app, lib), lib, achievementId: achievement.id };
  }
  const extra: Extra = { id: uid(), text: text.trim(), requirementId, target };
  const app = confirmEvidence({ ...s.app, extras: [...extrasOf(s.app), extra] }, requirementId, extra.id);
  return { app: syncDraft(app, s.lib), lib: s.lib, achievementId: extra.id };
}

/** Build the tailored draft the first time the user reaches the resume step. */
export function startResume(app: Application, lib: CareerLibrary): Application {
  if (app.draft) return app;
  const eff = effectiveLibrary(app, lib);
  const job = analyze(app);
  const report = match(app, eff, job);
  const draft = buildDraft(app, eff, job, report);
  const withDraft = touch({ ...ensureBaseline(app, lib), draft });
  return recordScore(withDraft, "Built your tailored resume", scoreDraft(draft, eff, withDraft, job));
}

/** Start over from the library (used by "Rebuild from my library"). */
export function rebuildDraft(app: Application, lib: CareerLibrary): Application {
  return startResume({ ...app, draft: null, reviewed: [] }, lib);
}

/**
 * Keep an existing draft in step with decisions made after it was built:
 * newly confirmed examples are added to the top of their role, rejected
 * ones are removed. User edits are never overwritten.
 */
export function syncDraft(app: Application, lib: CareerLibrary): Application {
  if (!app.draft) return app;
  const eff = effectiveLibrary(app, lib);
  const draft: Draft = structuredClone(app.draft);
  const present = new Set(draft.roles.flatMap((r) => r.bullets.map((b) => b.sourceId)).concat(draft.projects.flatMap((p) => p.bullets.map((b) => b.sourceId))));
  for (const id of Object.values(app.confirmed).flat()) {
    if (present.has(id)) continue;
    const role = eff.roles.find((r) => r.achievements.some((a) => a.id === id));
    const project = eff.projects.find((p) => p.achievements.some((a) => a.id === id));
    const text = [...eff.roles, ...eff.projects].flatMap((x) => x.achievements).concat(eff.loose).find((a) => a.id === id)?.text;
    if (!text) continue;
    const b = { id: uid(), text, sourceId: id };
    const dr = role && draft.roles.find((r) => r.roleId === role.id);
    const dp = project && draft.projects.find((p) => p.projectId === project.id);
    if (dr) dr.bullets.unshift(b);
    else if (role) draft.roles.push({ roleId: role.id, title: role.title, company: role.company, location: role.location, start: role.start, end: role.end, include: true, bullets: [b] });
    else if (dp) {
      dp.bullets.unshift(b);
      dp.include = true;
    } else if (draft.roles[0]) draft.roles[0].bullets.push(b);
    present.add(id);
  }
  const rejected = new Set(app.rejected);
  const keep = (b: { sourceId?: string }) => !b.sourceId || !rejected.has(b.sourceId);
  for (const r of draft.roles) r.bullets = r.bullets.filter(keep);
  for (const p of draft.projects) p.bullets = p.bullets.filter(keep);
  return touch({ ...app, draft });
}

export function setDraft(app: Application, lib: CareerLibrary, draft: Draft, label?: string): Application {
  const next = touch({ ...app, draft });
  if (!label) return next;
  return recordScore(next, label, scoreDraft(draft, effectiveLibrary(app, lib), next));
}

/**
 * Achievements used in the final resume are remembered in the library.
 * `exported` is the draft the file was made from, when it may differ from the
 * application's current draft.
 */
export function finishExport(s: FlowState, exported: Draft | null = s.app.draft): FlowState {
  if (!exported) return s;
  const ids = [...exported.roles, ...exported.projects]
    .filter((x) => x.include)
    .flatMap((x) => x.bullets.map((b) => b.sourceId))
    .filter((x): x is string => !!x);
  let lib = markUsed(s.lib, ids, s.app.id);
  if (exported.summary.trim()) lib = addSummary(lib, exported.summary, [s.app.job.title, s.app.job.company].filter(Boolean).join(" – "));
  return { app: s.app.status === "draft" ? setStatus(s.app, "ready") : s.app, lib };
}
