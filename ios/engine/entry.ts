/**
 * The shared engine as one JavaScript file for the native iPhone app, which
 * runs it in JavaScriptCore. Swift calls `EleveEngine.call(name, argsJson)`
 * and gets JSON back, so data crosses the bridge as plain JSON both ways.
 *
 * Built by `npm run ios:engine` (scripts/build-ios-engine.mjs).
 */
import * as application from "../../src/lib/engine/application.ts";
import * as backup from "../../src/lib/engine/backup.ts";
import * as career from "../../src/lib/engine/career.ts";
import * as flow from "../../src/lib/engine/flow.ts";
import * as generator from "../../src/lib/engine/generate.ts";
import * as imports from "../../src/lib/engine/import.ts";
import * as job from "../../src/lib/engine/job.ts";
import * as libraryOps from "../../src/lib/engine/library-ops.ts";
import * as matching from "../../src/lib/engine/match.ts";
import * as migrate from "../../src/lib/engine/migrate.ts";
import * as score from "../../src/lib/engine/score.ts";
import * as snapshots from "../../src/lib/engine/snapshots.ts";
import * as samples from "../../src/lib/engine/samples.ts";
import * as exportText from "../../src/lib/export/text.ts";
import * as exportHtml from "../../src/lib/export/html.ts";
import * as packet from "./packet.ts";
import * as adapt from "../../src/app-state/adapt.ts";
import * as editor from "../../src/app-state/editor.ts";
import * as opportunity from "../../src/app-state/opportunity.ts";
import * as libraryScreen from "../../src/app-state/library.ts";
import * as documents from "../../src/app-state/documents.ts";
import * as docMenus from "../../src/ui/doc-menu.ts";
import * as review from "../../src/app-state/review.ts";
import * as doc from "../../src/ui/doc.ts";
import * as lineScan from "../../src/lib/engine/scan.ts";
import { analyzeText } from "../../src/lib/ats-text.ts";
import { hasNumber } from "../../src/lib/engine/text.ts";
import { canonicalSkill, skillsIn } from "../../src/lib/engine/skills.ts";
import { fileBaseName, uid } from "../../src/lib/resume.ts";
import { setDeterministic } from "./determinism.ts";
import "./polyfills.ts";

type Fn = (...args: unknown[]) => unknown;
const api: Record<string, Fn> = {};
const modules = { application, career, flow, generator, imports, job, libraryOps, matching, migrate, score, exportText, exportHtml, packet, adapt, editor, lineScan, opportunity, libraryScreen, documents, docMenus, review };
for (const [moduleName, mod] of Object.entries(modules)) {
  for (const [name, value] of Object.entries(mod)) {
    if (typeof value !== "function") continue;
    if (api[name] && api[name] !== value) throw new Error(`Engine function "${name}" is exported by two modules (${moduleName})`);
    api[name] = value as Fn;
  }
}

// The web editor's document model (src/ui/doc.ts), named doc… so its moves don't clash with the draft's.
for (const [name, value] of Object.entries(doc)) {
  if (typeof value === "function") api[`doc${name[0].toUpperCase()}${name.slice(1)}`] = value as Fn;
}
api.analyzeText = analyzeText as Fn;
api.sampleLibrary = samples.sampleLibrary as Fn;
api.samplePostings = () => ({ sample: samples.SAMPLE_POSTING, platform: samples.PLATFORM_POSTING, lowMatch: samples.LOW_MATCH_POSTING });
api.__setDeterministic = setDeterministic as Fn;
/** The state saved by the Expo app's zustand stores ({"state": {...}, "version": n}): one key of it, or null. */
api.__persistedState = ((raw: string | null, key: string) => {
  if (!raw) return null;
  try {
    return (JSON.parse(raw) as { state?: Record<string, unknown> })?.state?.[key] ?? null;
  } catch {
    return null;
  }
}) as Fn;
/** Shallow-merge plain fields into a value (for simple edits such as a job title). */
api.__merge = ((value: Record<string, unknown>, patch: Record<string, unknown>) => ({ ...value, ...patch })) as Fn;
/** Set one nested field without changing the rest: `__setIn(app, ["job", "title"], "Engineer")`. */
api.__setIn = ((value: unknown, path: (string | number)[], next: unknown): unknown => {
  if (!path.length) return next;
  const [head, ...rest] = path;
  const base = (value && typeof value === "object" ? value : {}) as Record<string | number, unknown>;
  const copy = Array.isArray(base) ? [...base] : { ...base };
  (copy as Record<string | number, unknown>)[head] = (api.__setIn as (v: unknown, p: (string | number)[], n: unknown) => unknown)(base[head], rest, next);
  return copy;
}) as Fn;
/**
 * Everything a step screen shows, in one call: the job as analysed, the
 * evidence report, the current scores, and the application's decisions.
 * The score is the draft's once there is one, else the untailored library's,
 * as on the web.
 */
api.__flowView = ((app: application.Application, rawLib: career.CareerLibrary) => {
  const lib = flow.effectiveLibrary(app, rawLib);
  const job = application.analyze(app);
  const report = application.match(app, lib, job);
  const s = app.draft ? application.scoreDraft(app.draft, lib, app, job) : score.scoreResume(application.draftToResume(application.baselineDraft(lib), lib, app), job);
  const rejected = new Set(app.rejected);
  const hidden = career.allAchievements(rawLib).filter((a) => rejected.has(a.achievement.id)).map((a) => ({ id: a.achievement.id, text: a.achievement.text }));
  return {
    job,
    report: { requirements: report.requirements, matchingSkills: report.matchingSkills, relatedSkills: report.relatedSkills, missingSkills: report.missingSkills, experiences: report.experiences.map((x) => ({ id: x.role.id, label: career.roleLabel(x.role), supports: x.requirementIds.length })), projects: report.projects.map((x) => ({ id: x.project.id, label: x.project.name, supports: x.requirementIds.length })) },
    score: { alignment: s.alignment, readiness: s.readiness, coverage: s.coverage, keywords: s.keywords, format: s.format, quality: s.quality },
    libraryEmpty: career.isLibraryEmpty(rawLib),
    hidden,
    detail: { job: app.job, ignored: app.ignored, confirmed: app.confirmed, rejected: app.rejected, hasDraft: !!app.draft, baseline: app.baseline },
  };
}) as Fn;
// ---------------------------------------------------------------------------
// Steps 3 and 4 (Story and Refine). Each helper is what one web screen
// computes in its render or one of its handlers, so the iPhone shows and
// does the same thing.
// ---------------------------------------------------------------------------

type App = application.Application;
type Lib = career.CareerLibrary;
type State = flow.FlowState;
const ORDER = ["job", "matches", "story", "resume", "review"];

/** Move to a step like the web's Flow: from Story on, record the starting score; from Refine on, build the draft. */
api.__goStep = ((s: State, step: application.Step): State => {
  let next = application.goTo(s.app, step);
  if (ORDER.indexOf(step) >= ORDER.indexOf("story")) next = flow.ensureBaseline(next, s.lib);
  if (ORDER.indexOf(step) >= ORDER.indexOf("resume")) next = flow.startResume(next, s.lib);
  return { app: next, lib: s.lib };
}) as Fn;

/** Where a new example can go: each role, each project, or somewhere else. */
const targetsOf = (lib: Lib) => [
  ...lib.roles.map((r) => ({ key: `role:${r.id}`, label: career.roleLabel(r), target: { kind: "role", id: r.id } })),
  ...lib.projects.map((p) => ({ key: `project:${p.id}`, label: `${p.name} (project)`, target: { kind: "project", id: p.id } })),
  { key: "loose", label: "Somewhere else (volunteering, study, side work)", target: { kind: "loose" } },
];

/** The Story step: the questions still open, what was skipped, and progress. */
api.__storyView = ((app: App, rawLib: Lib) => {
  const lib = flow.effectiveLibrary(app, rawLib);
  const job = application.analyze(app);
  const report = application.match(app, lib, job);
  const questions = application.storyQuestions(app, lib, report, 12);
  const skipped = report.requirements.filter((m) => app.skipped.includes(m.requirement.id)).map((m) => ({ id: m.requirement.id, text: m.requirement.text }));
  const answered = report.requirements.filter((m) => (app.confirmed[m.requirement.id] ?? []).length > 0);
  const strong = report.requirements.filter((m) => m.coverage === "strong").length;
  const total = questions.length + skipped.length + answered.filter((m) => m.coverage === "strong").length;
  return { questions, skipped, answered: answered.length, strong, requirements: report.requirements.length, total: Math.max(total, 1), targets: targetsOf(rawLib) };
}) as Fn;

/** Live help while typing a new example: a near-duplicate in the library, skills it names, and whether it has a number. */
api.__exampleHelp = ((rawLib: Lib, text: string, skills: string[]) => {
  const dup = text.trim().length > 20 ? career.findSimilarAchievements(rawLib, text)[0] : undefined;
  return {
    similar: dup ? { id: dup.located.achievement.id, text: dup.located.achievement.text } : null,
    mentioned: skillsIn(text).filter((k) => skills.includes(k)),
    hasNumber: hasNumber(text),
    words: text.trim().split(/\s+/).filter(Boolean).length,
  };
}) as Fn;

/** Answer a question with a new example, saved to the library or kept for this application only. */
api.__answerWithNew = ((s: State, requirementId: string, text: string, target: libraryOps.Target, save: boolean, skills: string[]): State => {
  const r = flow.answerWithNew(s, requirementId, text, target, { saveToLibrary: save, skills, addSkillsToLibrary: save });
  return { app: r.app, lib: r.lib };
}) as Fn;

/** The Refine step: the draft, its sections, advice for the current one, and what each editor offers. */
api.__resumeView = ((app: App, rawLib: Lib) => {
  const draft = app.draft;
  if (!draft) return null;
  const lib = flow.effectiveLibrary(app, rawLib);
  const job = application.analyze(app);
  const report = application.match(app, lib, job);
  const s = application.scoreDraft(draft, lib, app, job);
  const sections = application.sectionsFor(draft, report);
  const section = sections.includes(app.section) ? app.section : sections[0];
  const suggestion = application.suggestedSummary(lib, job, report);
  const alternatives = [
    ...(suggestion && suggestion !== draft.summary ? [{ label: "Built from your experience", text: suggestion }] : []),
    ...lib.summaries.filter((v) => v.text !== draft.summary).map((v) => ({ label: v.label ? `Saved · ${v.label}` : "Saved summary", text: v.text })),
  ];
  const roles = draft.roles.map((r) => {
    const libRole = lib.roles.find((x) => x.id === r.roleId);
    const used = new Set(r.bullets.map((b) => b.sourceId));
    const relevant = report.achievements.filter((a) => a.located.owner.kind === "role" && a.located.owner.role.id === r.roleId && !used.has(a.located.achievement.id));
    const others = (libRole?.achievements ?? []).filter((a) => !used.has(a.id) && !relevant.some((x) => x.located.achievement.id === a.id));
    return {
      roleId: r.roleId,
      label: career.roleLabel(r),
      dates: [r.start, r.end].filter(Boolean).join(" – "),
      bullets: r.bullets.map((b) => {
        const original = libRole?.achievements.find((a) => a.id === b.sourceId);
        return {
          id: b.id,
          canSaveWording: !!original && original.text !== b.text && !original.variants.some((v) => v.text === b.text),
          canSaveToLibrary: !b.sourceId && b.text.trim().length > 10,
        };
      }),
      relevantCount: relevant.length,
      available: [...relevant.map((a) => ({ id: a.located.achievement.id, text: a.located.achievement.text, why: a.reasons[0] ?? "" })), ...others.map((a) => ({ id: a.id, text: a.text, why: "" }))],
    };
  });
  const jobSkills = new Set([...job.requiredSkills, ...job.preferredSkills].map((k) => k.toLowerCase()));
  const has = (k: string) => draft.skills.some((d) => canonicalSkill(d).toLowerCase() === k.toLowerCase());
  const evidenced = report.matchingSkills.filter((k) => !has(k));
  return {
    draft,
    sections,
    section,
    reviewed: app.reviewed,
    advice: application.sectionAdvice(section, draft, job, report, s),
    score: { alignment: s.alignment, readiness: s.readiness },
    jobTitle: app.job.title,
    alternatives,
    roles,
    relevantSkills: draft.skills.filter((k) => jobSkills.has(canonicalSkill(k).toLowerCase())),
    evidencedSkills: evidenced,
    otherSkills: lib.skills.filter((k) => !has(k) && !evidenced.includes(k)),
  };
}) as Fn;

type Key = string | number | { id: string };
type DraftOp =
  | { op: "set"; path: Key[]; value: unknown }
  | { op: "remove"; path: Key[] }
  | { op: "move"; path: Key[]; by: number }
  | { op: "push"; path: Key[]; value: Record<string, unknown> };

/** Walk a path; `{id}` picks the array element with that id, so edits land on the right bullet after a reorder. */
function locate(root: unknown, path: Key[]): { parent: Record<string | number, unknown>; key: string | number } | null {
  let node = root as Record<string | number, unknown>;
  for (let i = 0; i < path.length; i++) {
    if (node == null || typeof node !== "object") return null;
    const step = path[i];
    const key = typeof step === "object" ? (Array.isArray(node) ? (node as { id?: string }[]).findIndex((x) => typeof step?.id === "string" && x?.id === step.id) : -1) : step;
    if (key === -1) return null;
    if (i === path.length - 1) return { parent: node, key };
    node = node[key] as Record<string | number, unknown>;
  }
  return null;
}

/** Edit the draft with a list of small operations, then save it the way the web's `setDraft` does. */
api.__editDraft = ((app: App, rawLib: Lib, ops: DraftOp[], label?: string) => {
  if (!app.draft) return app;
  const d = structuredClone(app.draft);
  for (const o of ops) {
    if (o.op === "push") {
      const at = locate(d, o.path);
      const list = at?.parent[at.key];
      if (Array.isArray(list)) list.push(o.value.id === "" ? { ...o.value, id: uid() } : o.value);
      continue;
    }
    const at = locate(d, o.path);
    if (!at) continue;
    if (o.op === "set") at.parent[at.key] = o.value;
    else if (Array.isArray(at.parent) && typeof at.key === "number") {
      if (o.op === "remove") at.parent.splice(at.key, 1);
      else {
        const to = at.key + o.by;
        if (to >= 0 && to < at.parent.length) [at.parent[at.key], at.parent[to]] = [at.parent[to], at.parent[at.key]];
      }
    }
  }
  return flow.setDraft(app, rawLib, d, label || undefined);
}) as Fn;

/** Change Refine's section; leaving one forwards marks it reviewed and records the score, as on the web. */
api.__goSection = ((app: App, rawLib: Lib, next: application.ResumeSection, markDone: boolean) => {
  if (!app.draft) return app;
  const lib = flow.effectiveLibrary(app, rawLib);
  const job = application.analyze(app);
  const report = application.match(app, lib, job);
  const s = application.scoreDraft(app.draft, lib, app, job);
  const sections = application.sectionsFor(app.draft, report);
  const current = sections.includes(app.section) ? app.section : sections[0];
  const reviewed = markDone && !app.reviewed.includes(current) ? [...app.reviewed, current] : app.reviewed;
  return application.recordScore({ ...app, section: next, reviewed, updatedAt: Date.now() }, `Reviewed ${application.SECTION_LABEL[current].toLowerCase()}`, s);
}) as Fn;

/** "Improve this section": the proposed draft, the scores before and after, and one line saying what changes. */
api.__suggestImprovement = ((app: App, rawLib: Lib, section: application.ResumeSection) => {
  if (!app.draft) return null;
  const lib = flow.effectiveLibrary(app, rawLib);
  const job = application.analyze(app);
  const report = application.match(app, lib, job);
  const imp = application.suggestImprovement(section, app.draft, lib, app, job, report);
  if (!imp) return null;
  const before = app.draft;
  const after = imp.draft;
  let preview: string;
  if (section === "summary") preview = after.summary;
  else if (section === "skills") preview = `New order: ${after.skills.slice(0, 10).join(", ")}${after.skills.length > 10 ? "…" : ""}`;
  else if (section === "experience") {
    const added = after.roles.reduce((n, r, i) => n + r.bullets.filter((b) => !before.roles[i]?.bullets.some((x) => x.sourceId === b.sourceId)).length, 0);
    preview = `Puts your most relevant achievements first${added ? ` and adds ${added} relevant achievement${added > 1 ? "s" : ""} from your library` : ""}.`;
  } else if (section === "projects") preview = `Includes: ${after.projects.filter((p) => p.include).map((p) => p.name).join(", ")}`;
  else preview = "Includes all your education and certifications.";
  return {
    draft: after,
    before: { alignment: imp.before.alignment, readiness: imp.before.readiness },
    after: { alignment: imp.after.alignment, readiness: imp.after.readiness },
    preview,
    current: section === "summary" ? before.summary : "",
  };
}) as Fn;

/** Use a proposed draft. */
api.__applyDraft = ((app: App, rawLib: Lib, draft: application.Draft, label: string) => flow.setDraft(app, rawLib, draft, label)) as Fn;

/** Save a bullet written on this resume as a new achievement of its role, and link the bullet to it. */
api.__saveBulletToLibrary = ((s: State, roleId: string, bulletId: string): State => {
  const role = s.app.draft?.roles.find((r) => r.roleId === roleId);
  const bullet = role?.bullets.find((b) => b.id === bulletId);
  if (!s.app.draft || !bullet) return s;
  const res = libraryOps.addAchievement(s.lib, { kind: "role", id: roleId }, bullet.text, "application");
  const d = structuredClone(s.app.draft);
  const b = d.roles.find((r) => r.roleId === roleId)!.bullets.find((x) => x.id === bulletId)!;
  b.sourceId = res.achievement.id;
  return { app: flow.setDraft(s.app, res.library, d), lib: res.library };
}) as Fn;

/** Add a skill to the resume, and to the library if it isn't there yet. */
api.__addSkill = ((s: State, name: string): State => {
  const c = canonicalSkill(name);
  const d = s.app.draft;
  if (!c || !d || d.skills.some((k) => canonicalSkill(k).toLowerCase() === c.toLowerCase())) return s;
  const lib = s.lib.skills.some((k) => k.toLowerCase() === c.toLowerCase()) ? s.lib : libraryOps.addSkills(s.lib, [c]);
  return { app: flow.setDraft(s.app, lib, { ...d, skills: [...d.skills, c] }), lib };
}) as Fn;

/** Add education or a certification to the library and this resume. */
api.__addCredential = ((s: State, kind: career.Credential["kind"], title: string, org: string, year: string): State => {
  if (!s.app.draft || !title.trim()) return s;
  const c = career.newCredential(kind, title, org, year);
  const lib = { ...s.lib, credentials: [...s.lib.credentials, c] };
  return { app: flow.setDraft(s.app, lib, { ...s.app.draft, credentials: [...s.app.draft.credentials, { ...c, include: true }] }), lib };
}) as Fn;

/** "Rebuild from library". */
api.__rebuild = ((s: State): State => ({ app: flow.rebuildDraft(s.app, s.lib), lib: s.lib })) as Fn;
// ---------------------------------------------------------------------------
// Step 5 (Review and export)
// ---------------------------------------------------------------------------

/** The Review step: the resume, scores against the starting point, what's left to gain, and saved versions. */
api.__reviewView = ((app: App, rawLib: Lib) => {
  const draft = app.draft;
  if (!draft) return null;
  const lib = flow.effectiveLibrary(app, rawLib);
  const job = application.analyze(app);
  const report = application.match(app, lib, job);
  const resume = application.draftToResume(draft, lib, app);
  const s = application.scoreDraft(draft, lib, app, job);
  const req = (r: score.RequirementScore) => ({ text: r.text, why: r.why });
  return {
    resume,
    fileBase: fileBaseName(resume),
    stats: { roles: draft.roles.filter((r) => r.include).length, skills: draft.skills.length },
    score: { alignment: s.alignment, readiness: s.readiness, coverage: s.coverage, keywords: s.keywords, format: s.format, quality: s.quality },
    baseline: app.baseline ?? null,
    supported: s.requirements.filter((r) => r.status === "shown").map(req),
    partial: s.requirements.filter((r) => r.status === "listed" || r.status === "related").map(req),
    missing: s.requirements.filter((r) => r.status === "missing").map(req),
    issues: s.checks.filter((c) => c.status !== "pass").map((c) => ({ id: c.id, label: c.label, failed: c.status === "fail", tip: c.tip ?? c.detail ?? "" })),
    warnings: s.warnings,
    gains: score.biggestGains(s, 3),
    sections: application.sectionsFor(draft, report),
    history: app.history.slice(-6).map((h) => ({ label: h.label, alignment: h.alignment })),
    versions: app.versions.slice(0, 5).map((v) => ({ id: v.id, label: v.label, at: v.at, alignment: v.alignment })),
  };
}) as Fn;

/** A saved version's resume, to export it again. */
api.__versionResume = ((app: App, versionId: string) => app.versions.find((v) => v.id === versionId)?.resume ?? null) as Fn;

/** After an export: save it as a version, remember what was used in the library, and mark the application ready. */
api.__finishExport = ((s: State, label: string): State => flow.finishExport({ app: application.saveVersion(s.app, s.lib, label), lib: s.lib })) as Fn;

/** Go back to an earlier step, optionally at a Refine section; with a requirement, reopen its skipped question. */
api.__revisit = ((app: App, step: application.Step, section: application.ResumeSection | null, requirementId: string | null) => {
  const base = requirementId ? flow.unskipRequirement(app, requirementId) : app;
  return { ...base, step, ...(section ? { section } : {}), updatedAt: Date.now() };
}) as Fn;

// ---------------------------------------------------------------------------
// Career library, applications list and import (M6)
// ---------------------------------------------------------------------------

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const achievementRow = (a: career.Achievement) => ({
  id: a.id,
  text: a.text,
  meta: [a.skills.slice(0, 4).join(", "), a.usedIn.length ? `used in ${plural(a.usedIn.length, "application")}` : "", a.variants.length ? `${plural(a.variants.length, "tailored wording")}` : ""].filter(Boolean).join(" · "),
});

/** The career library as its screen shows it. */
api.__libraryView = ((lib: Lib) => {
  const size = career.librarySize(lib);
  return {
    profile: lib.profile,
    size: { roles: size.roles, achievements: size.achievements, skills: size.skills },
    empty: career.isLibraryEmpty(lib),
    roles: lib.roles.map((r) => ({
      id: r.id,
      label: career.roleLabel(r),
      title: r.title,
      company: r.company,
      location: r.location,
      start: r.start,
      end: r.end,
      dates: [[r.start, r.end].filter(Boolean).join(" – "), r.location].filter(Boolean).join(" · "),
      achievements: r.achievements.map(achievementRow),
    })),
    projects: lib.projects.map((p) => ({ id: p.id, name: p.name, link: p.link, description: p.description, achievements: p.achievements.map(achievementRow) })),
    loose: lib.loose.map(achievementRow),
    skills: lib.skills,
    credentials: lib.credentials,
    summaries: lib.summaries.map((v) => ({ id: v.id, label: v.label, text: v.text })),
    headlines: lib.headlines.map((v) => ({ id: v.id, label: v.label, text: v.text })),
  };
}) as Fn;

type ListKey = "roles" | "projects" | "credentials" | "summaries" | "headlines";
const touchLib = (lib: Lib): Lib => ({ ...lib, updatedAt: Date.now() });

/** Add an achievement to a role, a project, or the loose list. */
api.__addAchievement = ((lib: Lib, target: libraryOps.Target, text: string) => (text.trim() ? libraryOps.addAchievement(lib, target, text.trim(), "manual").library : lib)) as Fn;

/** Add or edit a role, like the web's role form: new achievements one per line, roles kept in date order. */
api.__saveRole = ((lib: Lib, roleId: string | null, fields: Pick<career.Role, "title" | "company" | "location" | "start" | "end">, lines: string[]) => {
  const bullets = lines.map((l) => l.trim()).filter(Boolean);
  const added = career.newRole({}, bullets, "manual").achievements;
  const roles = roleId
    ? lib.roles.map((r) => (r.id === roleId ? { ...r, ...fields, achievements: [...r.achievements, ...added] } : r))
    : [...lib.roles, career.newRole(fields, bullets, "manual")];
  return touchLib({ ...lib, roles: career.sortRoles(roles) });
}) as Fn;

/** Delete an item from one of the library's lists. */
api.__removeFromLibrary = ((lib: Lib, key: ListKey, id: string) => touchLib({ ...lib, [key]: (lib[key] as { id: string }[]).filter((x) => x.id !== id) })) as Fn;

/** Change one field of a project or credential. */
api.__setInLibrary = ((lib: Lib, key: "projects" | "credentials", id: string, field: string, value: string) =>
  touchLib({ ...lib, [key]: (lib[key] as { id: string }[]).map((x) => (x.id === id ? { ...x, [field]: value } : x)) })) as Fn;

api.__addProject = ((lib: Lib) => touchLib({ ...lib, projects: [...lib.projects, career.newProject({ name: "New project" })] })) as Fn;
api.__addLibraryCredential = ((lib: Lib, kind: career.Credential["kind"]) => touchLib({ ...lib, credentials: [...lib.credentials, career.newCredential(kind, "")] })) as Fn;

/** Change a contact detail; links come as one per line. */
api.__setProfile = ((lib: Lib, field: keyof career.Profile, value: string) =>
  touchLib({ ...lib, profile: { ...lib.profile, [field]: field === "links" ? value.split("\n").map((x) => x.trim()).filter(Boolean) : value } })) as Fn;

/** Rows for the Applications list. */
api.__applicationRows = ((apps: App[]) =>
  apps.map((a) => {
    const since = application.statusSince(a);
    return {
      id: a.id,
      detail: [a.job.company, a.sent ? `sent as ${a.sent.via === "docx" ? "Word" : a.sent.via === "pdf" ? "PDF" : a.sent.via}, fit ${a.sent.alignment}` : "not sent yet"].filter(Boolean).join(" · "),
      statusSince: since,
      followUp: application.followUpHint(a),
    };
  })) as Fn;

/** What a resume's text would add to the library, before anything is saved. */
api.__importPreview = ((text: string) => {
  const r = imports.parseResumeText(text);
  const lib = r.library;
  return {
    library: lib,
    unplaced: r.unplaced,
    counts: { roles: lib.roles.length, achievements: career.allAchievements(lib).length, skills: lib.skills.length, credentials: lib.credentials.length },
    contact: [lib.profile.name, lib.profile.email, lib.profile.location].filter(Boolean).join(" · "),
    roles: lib.roles.map((x) => ({ id: x.id, label: career.roleLabel(x), dates: [x.start, x.end].filter(Boolean).join(" – "), achievements: x.achievements.map((a) => a.text) })),
  };
}) as Fn;

/** Add an imported library to the user's, skipping duplicates, with the web's message. */
api.__importMerge = ((base: Lib, incoming: Lib) => {
  const { library, report } = career.mergeLibraries(base, incoming);
  const parts = [report.rolesAdded && plural(report.rolesAdded, "role"), report.achievementsAdded && plural(report.achievementsAdded, "achievement"), report.skillsAdded && plural(report.skillsAdded, "skill")].filter(Boolean);
  let message = parts.length ? `Added ${parts.join(", ")} to your career library.` : "Everything in that resume was already in your library.";
  if (report.duplicatesSkipped) message += ` Skipped ${plural(report.duplicatesSkipped, "duplicate")}.`;
  return { library, message };
}) as Fn;

/** A backup file in the web app's format. */
api.__backup = ((lib: Lib, apps: App[]) => JSON.stringify(backup.makeBackup(lib, apps), null, 2)) as Fn;

/**
 * Restore a backup file the way the web app does: version 1 backups are
 * migrated, the library is merged into this one, and an application already
 * here is replaced only by a more recently changed copy. Nothing is removed.
 * Returns the merged library, the applications that were added or replaced,
 * and the message to show, or null if the file isn't a backup.
 */
api.__restore = ((lib: Lib, apps: App[], text: string) => {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const contents = backup.readBackup(data);
  if (!contents) return null;
  const merged = backup.mergeApplications(apps, contents.applications);
  return {
    library: career.mergeLibraries(lib, contents.library).library,
    changed: merged.apps.filter((a) => !apps.includes(a)),
    message: backup.restoreMessage(contents, merged.added, merged.updated),
  };
}) as Fn;

/**
 * Add a snapshot of the library and applications to the stored list (the
 * snapshots file's text, which may be missing or damaged). Returns the new
 * list, or null when there is nothing worth keeping.
 */
api.__snapshot = ((stored: string | null, lib: Lib, apps: App[], reason: snapshots.SnapshotReason) => {
  if (!snapshots.hasContent(career.normalizeLibrary(lib)) && !apps.length) return null;
  let list: snapshots.Snapshot[] = [];
  try {
    list = snapshots.readSnapshots(stored ? JSON.parse(stored) : []);
  } catch {
    list = [];
  }
  return snapshots.addSnapshot(list, career.normalizeLibrary(lib), apps, reason);
}) as Fn;

/** Stored snapshots, newest first, damaged ones dropped. */
api.__snapshots = ((stored: string | null) => {
  try {
    return snapshots.readSnapshots(stored ? JSON.parse(stored) : []);
  } catch {
    return [];
  }
}) as Fn;

/** Its arguments as one array, so Swift can pass a list of mixed values as one argument. */
api.__list = ((...args: unknown[]) => args) as Fn;
/** Length of an array (0 for anything else), so Swift can walk engine arrays without modelling them. */
api.__length = ((value: unknown) => (Array.isArray(value) ? value.length : 0)) as Fn;
/** Read one field of a value, so Swift can pass parts of engine data along without modelling them. */
api.__pick = ((value: Record<string, unknown>, key: string) => value?.[key] ?? null) as Fn;

/** Call an engine function by name with a JSON array of arguments; returns JSON. */
export function call(name: string, argsJson: string): string {
  const fn = api[name];
  if (typeof fn !== "function") throw new Error(`Unknown engine function: ${name}`);
  const args = JSON.parse(argsJson) as unknown[];
  const result = fn(...args);
  return result === undefined ? "null" : JSON.stringify(result);
}

/** Names Swift can call, sorted. */
export function functions(): string {
  return JSON.stringify(Object.keys(api).sort());
}
