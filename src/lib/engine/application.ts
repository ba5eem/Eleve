import type { Letter } from "./generate.ts";
import type { Resume } from "../types.ts";
import { uid } from "../resume.ts";
import { ACTION_VERBS } from "../ats.ts";
import {
  allAchievements,
  roleLabel,
  sortRoles,
  uniqueSkills,
  yearsOfExperience,
  type CareerLibrary,
  type Credential,
} from "./career.ts";
import { parseJob, type JobProfile } from "./job.ts";
import { matchCareer, type MatchReport } from "./match.ts";
import { scoreResume, type ScoreBreakdown } from "./score.ts";
import { canonicalSkill, mentions, skillKind } from "./skills.ts";
import { overlap, sharedTokens, tokenSet } from "./text.ts";

/**
 * A job application: one opportunity, the user's decisions about it, and a
 * tailored resume draft. The draft is a copy, so editing it never changes
 * the career library or other applications.
 */

export type Step = "job" | "matches" | "story" | "resume" | "review";
export type AppStatus = "saved" | "applied" | "interviewing" | "offer" | "rejected" | "withdrawn";
export type ResumeSection = "summary" | "experience" | "skills" | "projects" | "education";

export const STEPS: { id: Step; label: string; title: string }[] = [
  { id: "job", label: "Job", title: "The opportunity" },
  { id: "matches", label: "Matches", title: "Your matches" },
  { id: "story", label: "Story", title: "Build your story" },
  { id: "resume", label: "Refine", title: "Refine your resume" },
  { id: "review", label: "Review", title: "Review and export" },
];

export const STATUSES: { id: AppStatus; label: string }[] = [
  { id: "saved", label: "Saved" },
  { id: "applied", label: "Applied" },
  { id: "interviewing", label: "Interviewing" },
  { id: "offer", label: "Offer" },
  { id: "rejected", label: "Rejected" },
  { id: "withdrawn", label: "Withdrawn" },
];

/**
 * Statuses from before version 3. "draft" and "ready" both become Saved;
 * "closed" becomes Rejected, which the user can change to Withdrawn.
 */
const LEGACY_STATUS: Record<string, AppStatus> = { draft: "saved", ready: "saved", closed: "rejected" };

/** A status read from storage or a file, in the current set. Unknown values become Saved. */
export function migrateStatus(value: unknown): AppStatus {
  if (typeof value === "string") {
    if (STATUSES.some((s) => s.id === value)) return value as AppStatus;
    if (value in LEGACY_STATUS) return LEGACY_STATUS[value];
  }
  return "saved";
}

/** True when an application still has a status, or a status log entry, from before version 3. */
export function needsMigration(app: { status?: unknown; statusLog?: { status?: unknown }[] }): boolean {
  const known = (v: unknown) => STATUSES.some((s) => s.id === v);
  return !known(app?.status) || (Array.isArray(app?.statusLog) && app.statusLog.some((e) => !known(e?.status)));
}

/**
 * Bring an application saved by an older version up to date. Only the status
 * and its log change; everything else is kept as it was. Returns the same
 * object when nothing needs to change.
 */
export function migrateApplication<T extends { status?: unknown; statusLog?: { status?: unknown; at?: unknown }[] }>(app: T): T {
  if (!app || typeof app !== "object" || !needsMigration(app)) return app;
  const next = { ...app, status: migrateStatus(app.status) } as T;
  if (Array.isArray(app.statusLog)) next.statusLog = app.statusLog.map((e) => ({ ...e, status: migrateStatus(e?.status) }));
  return next;
}

export const SECTION_LABEL: Record<ResumeSection, string> = {
  summary: "Professional summary",
  experience: "Experience",
  skills: "Skills",
  projects: "Projects",
  education: "Education and certifications",
};

export interface DraftBullet {
  id: string;
  text: string;
  /** Library achievement this came from (absent for text written here). */
  sourceId?: string;
}

export interface DraftRole {
  roleId: string;
  title: string;
  company: string;
  location: string;
  start: string;
  end: string;
  include: boolean;
  bullets: DraftBullet[];
}

export interface DraftProject {
  projectId: string;
  name: string;
  link: string;
  description: string;
  include: boolean;
  bullets: DraftBullet[];
}

export interface Draft {
  headline: string;
  summary: string;
  roles: DraftRole[];
  projects: DraftProject[];
  skills: string[];
  credentials: (Credential & { include: boolean })[];
}

export interface ScorePoint {
  at: number;
  label: string;
  alignment: number;
  readiness: number;
}

export interface ResumeVersion {
  id: string;
  at: number;
  label: string;
  resume: Resume;
  alignment: number;
  readiness: number;
}

/** Change status and remember when, so the history can show "Applied 9 days ago". */
export function setStatus(app: Application, status: AppStatus, now = Date.now()): Application {
  if (app.status === status) return app;
  return { ...app, status, statusLog: [...(app.statusLog ?? []), { status, at: now }], updatedAt: now };
}

/** When the application entered its current status, if known. */
export function statusSince(app: Application): number | null {
  const log = app.statusLog ?? [];
  for (let i = log.length - 1; i >= 0; i--) if (log[i].status === app.status) return log[i].at;
  return null;
}

const DAY = 86_400_000;

/**
 * A gentle, optional nudge for applications that have been waiting a while.
 * Suggestions only; nothing here predicts an outcome.
 */
/** When the application's current wait started: its status change, or for a saved packet with no log, when it was frozen. */
export function waitingSince(app: Application): number | null {
  return statusSince(app) ?? (app.status === "saved" ? app.sent?.at ?? null : null);
}

export function followUpHint(app: Application, now = Date.now()): string | null {
  const since = waitingSince(app);
  if (since == null) return null;
  const days = Math.floor((now - since) / DAY);
  if (app.status === "applied" && days >= 7) return `Applied ${days} days ago. A short, polite follow-up is often welcome.`;
  if (app.status === "interviewing" && days >= 5) return `Interviewing for ${days} days. A thank-you note or check-in can keep things moving.`;
  if (app.status === "saved" && app.sent && days >= 3) return `Saved ${days} days ago. Apply when you're set, or mark it withdrawn.`;
  return null;
}

export interface Application {
  id: string;
  createdAt: number;
  updatedAt: number;
  status: AppStatus;
  /** When each status was set, oldest first. Optional: older data has none. */
  statusLog?: { status: AppStatus; at: number }[];
  step: Step;
  /** Furthest step reached, so the user can jump back and forth freely. */
  furthest: Step;
  job: { title: string; company: string; url: string; posting: string };
  /** Keywords or skills the user said to ignore for this job. */
  ignored: string[];
  /** Requirement id → library evidence ids the user confirmed or added. */
  confirmed: Record<string, string[]>;
  /** Evidence ids the user said do not apply. */
  rejected: string[];
  /** Requirement ids the user chose to skip in the story step. */
  skipped: string[];
  draft: Draft | null;
  /** The cover letter as edited for this application, before it was sent. */
  letter?: Letter;
  section: ResumeSection;
  reviewed: ResumeSection[];
  /** Score when the application started (library as-is vs this job). */
  baseline: { alignment: number; readiness: number } | null;
  history: ScorePoint[];
  versions: ResumeVersion[];
  /** Examples added for this application only (not saved to the library). */
  extras?: Extra[];
  /** The user's own notes about this job (contacts, dates, salary talk). */
  notes?: string;
  /** The last ATS scan score of the resume and of the letter, 0-100. */
  scans?: { resume?: number; letter?: number };
  /** Exactly what was sent, frozen when the user copied, downloaded, emailed or shared it. */
  sent?: SentPacket;
}

/**
 * The resume and letter as they left the app. Later edits to the library or
 * the draft never change it, so the history shows what the employer received.
 */
export interface SentPacket {
  at: number;
  /** How it left: "copy", "pdf", "docx", "email" or "share". */
  via: string;
  resume: Resume;
  letter: string;
  alignment: number;
  readiness: number;
}

/** Freeze what was sent. Sending again replaces the packet with the newer one. */
export function freezePacket(app: Application, packet: Omit<SentPacket, "at">, now = Date.now()): Application {
  return { ...app, sent: { ...packet, resume: structuredClone(packet.resume), at: now }, updatedAt: now };
}

/** Replace the notes. */
export function setNotes(app: Application, notes: string, now = Date.now()): Application {
  if ((app.notes ?? "") === notes) return app;
  return { ...app, notes, updatedAt: now };
}

export interface Extra {
  id: string;
  text: string;
  requirementId: string;
  target: { kind: "role"; id: string } | { kind: "project"; id: string } | { kind: "loose" };
}

export const stepIndex = (s: Step) => STEPS.findIndex((x) => x.id === s);

export function createApplication(posting: string, id = uid()): Application {
  const job = parseJob(posting);
  const now = Date.now();
  return {
    id,
    createdAt: now,
    updatedAt: now,
    status: "saved",
    step: "job",
    furthest: "job",
    job: { title: job.title, company: job.company, url: "", posting },
    ignored: [],
    confirmed: {},
    rejected: [],
    skipped: [],
    draft: null,
    section: "summary",
    reviewed: [],
    baseline: null,
    history: [],
    versions: [],
  };
}

export function appLabel(a: Pick<Application, "job">): string {
  return [a.job.title, a.job.company].filter(Boolean).join(" at ") || "Untitled application";
}

export function analyze(app: Application): JobProfile {
  const job = parseJob(app.job.posting, app.ignored);
  return { ...job, title: app.job.title || job.title, company: app.job.company || job.company };
}

export function match(app: Application, lib: CareerLibrary, job = analyze(app)): MatchReport {
  return matchCareer(job, lib, { rejected: app.rejected, confirmed: app.confirmed });
}

export function goTo(app: Application, step: Step): Application {
  const furthest = stepIndex(step) > stepIndex(app.furthest) ? step : app.furthest;
  return { ...app, step, furthest, updatedAt: Date.now() };
}

// ---------------------------------------------------------------------------
// Building the draft
// ---------------------------------------------------------------------------

const bullet = (text: string, sourceId?: string): DraftBullet => ({ id: uid(), text, sourceId });

/** Achievement ids to feature, best first, honoring confirmations and rejections. */
function featured(app: Application, report: MatchReport): string[] {
  const confirmed = Object.values(app.confirmed).flat();
  const ranked = report.achievements.map((a) => a.located.achievement.id);
  return [...new Set([...confirmed, ...ranked])].filter((id) => !app.rejected.includes(id));
}

/** The resume the user would send today without tailoring: library order, first summary. */
export function baselineDraft(lib: CareerLibrary): Draft {
  return {
    headline: lib.headlines[0]?.text ?? sortRoles(lib.roles)[0]?.title ?? "",
    summary: lib.summaries[0]?.text ?? "",
    roles: sortRoles(lib.roles).map((r, i) => ({
      roleId: r.id,
      title: r.title,
      company: r.company,
      location: r.location,
      start: r.start,
      end: r.end,
      include: true,
      bullets: r.achievements.slice(0, i < 2 ? 5 : 3).map((a) => bullet(a.text, a.id)),
    })),
    projects: lib.projects.map((p) => ({ projectId: p.id, name: p.name, link: p.link, description: p.description, include: false, bullets: p.achievements.slice(0, 2).map((a) => bullet(a.text, a.id)) })),
    skills: uniqueSkills(lib.skills),
    credentials: lib.credentials.map((c) => ({ ...c, include: true })),
  };
}

/** Pick the most relevant saved summary, if any. */
export function bestSummary(lib: CareerLibrary, job: JobProfile): string {
  const jt = tokenSet([job.title, ...job.requiredSkills].join(" "));
  const ranked = lib.summaries.map((s) => ({ s, score: overlap(jt, tokenSet(s.text)) + job.requiredSkills.filter((k) => mentions(s.text, k)).length * 0.2 })).sort((a, b) => b.score - a.score);
  return ranked[0]?.s.text ?? "";
}

/**
 * A factual summary assembled only from what the library already says:
 * the most recent title, years of experience computed from role dates,
 * skills that have evidence, and the strongest achievement.
 */
export function suggestedSummary(lib: CareerLibrary, job: JobProfile, report: MatchReport, now = new Date()): string {
  const roles = sortRoles(lib.roles);
  const title = lib.headlines[0]?.text || roles[0]?.title || "";
  if (!title && !roles.length) return "";
  const years = Math.floor(yearsOfExperience(lib.roles, now));
  const weight = (s: string) => job.keywords.find((k) => k.term === s)?.weight ?? 0;
  const shown = report.matchingSkills
    .filter((s) => report.requirements.some((m) => m.evidence.some((e) => e.skill === s && e.strength === "exact" && e.kind !== "skill")))
    .sort((a, b) => weight(b) - weight(a))
    .slice(0, 5);
  const list = shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}` : shown[0];
  let s = `${title || "Professional"}${years >= 1 ? ` with ${years} year${years === 1 ? "" : "s"} of experience` : ""}${list ? ` working with ${list}` : ""}.`;
  const top = report.achievements.find((a) => a.located.owner.kind === "role");
  if (top && top.located.owner.kind === "role") {
    const text = top.located.achievement.text.replace(/\.$/, "");
    const first = text.split(/\s+/)[0]?.toLowerCase() ?? "";
    if (ACTION_VERBS.has(first)) s += ` Most recently at ${top.located.owner.role.company || "my last role"}, ${text.charAt(0).toLowerCase()}${text.slice(1)}.`;
  }
  return s;
}

export function buildDraft(app: Application, lib: CareerLibrary, job: JobProfile, report: MatchReport): Draft {
  const order = featured(app, report);
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  const roles: DraftRole[] = sortRoles(lib.roles).map((r, i) => {
    const limit = i < 2 ? 5 : 3;
    const relevant = r.achievements.filter((a) => rank(a.id) !== Number.MAX_SAFE_INTEGER).sort((a, b) => rank(a.id) - rank(b.id));
    const others = r.achievements.filter((a) => !relevant.includes(a) && !app.rejected.includes(a.id));
    const chosen = [...relevant, ...others].slice(0, Math.max(limit, relevant.length > limit ? Math.min(relevant.length, limit + 1) : 0));
    return { roleId: r.id, title: r.title, company: r.company, location: r.location, start: r.start, end: r.end, include: true, bullets: chosen.map((a) => bullet(a.text, a.id)) };
  });
  const relevantProjects = new Set(report.projects.map((p) => p.project.id));
  const projects: DraftProject[] = lib.projects.map((p) => {
    const ach = [...p.achievements].filter((a) => !app.rejected.includes(a.id)).sort((a, b) => rank(a.id) - rank(b.id));
    return { projectId: p.id, name: p.name, link: p.link, description: p.description, include: relevantProjects.has(p.id), bullets: ach.slice(0, 3).map((a) => bullet(a.text, a.id)) };
  });
  return {
    headline: lib.headlines[0]?.text || sortRoles(lib.roles)[0]?.title || "",
    summary: bestSummary(lib, job) || suggestedSummary(lib, job, report),
    roles,
    projects,
    skills: orderSkills(lib, job, report),
    credentials: lib.credentials.map((c) => ({ ...c, include: true })),
  };
}

/** Job-relevant skills the user has first (in posting order), then the rest. Never adds skills the user hasn't got. */
export function orderSkills(lib: CareerLibrary, job: JobProfile, report: MatchReport, current = lib.skills): string[] {
  const have = uniqueSkills([...current.map(canonicalSkill)]);
  const evidenced = report.matchingSkills.filter((s) => report.requirements.some((m) => m.evidence.some((e) => e.skill === s && e.strength === "exact")));
  const jobOrder = [...job.requiredSkills, ...job.preferredSkills];
  const relevant = jobOrder.filter((s) => have.some((h) => h.toLowerCase() === s.toLowerCase()) || evidenced.includes(s));
  const rest = have.filter((h) => !relevant.some((r) => r.toLowerCase() === h.toLowerCase()));
  return uniqueSkills([...relevant, ...rest]).slice(0, Math.max(18, relevant.length));
}

const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);

/** A project's description and its chosen examples, all of them, as one line. */
function projectText(p: DraftProject): string {
  const parts = [p.description, ...p.bullets.map((b) => b.text)].map((t) => t.trim()).filter(Boolean);
  return parts.length > 1 ? parts.map(sentence).join(" ") : (parts[0] ?? "");
}

export function draftToResume(draft: Draft, lib: CareerLibrary, app: Pick<Application, "id" | "job" | "createdAt" | "updatedAt">): Resume {
  const projects = draft.projects.filter((p) => p.include);
  const certs = draft.credentials.filter((c) => c.include && c.kind === "certification");
  return {
    id: app.id,
    label: appLabel(app),
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
    job: { title: app.job.title, company: app.job.company, url: app.job.url, posting: app.job.posting, ignored: [] },
    basics: { ...lib.profile, links: [...lib.profile.links], headline: draft.headline, summary: draft.summary },
    experience: draft.roles
      .filter((r) => r.include)
      .map((r) => ({ id: r.roleId, company: r.company, role: r.title, location: r.location, start: r.start, end: r.end, bullets: r.bullets.map((b) => b.text).filter((t) => t.trim()) })),
    skills: draft.skills.length ? [{ id: "skills", name: "", items: draft.skills }] : [],
    education: draft.credentials.filter((c) => c.include && c.kind === "education").map((c) => ({ id: c.id, school: c.org, degree: c.title, year: c.year })),
    sections: [
      ...(projects.length
        ? [{ id: "projects", title: "Projects", items: projects.map((p) => [p.name, projectText(p), p.link].filter(Boolean).join(" – ")) }]
        : []),
      ...(certs.length ? [{ id: "certifications", title: "Certifications", items: certs.map((c) => [c.title, c.org, c.year].filter(Boolean).join(", ")) }] : []),
    ],
  };
}

export function scoreDraft(draft: Draft, lib: CareerLibrary, app: Application, job = analyze(app)): ScoreBreakdown {
  return scoreResume(draftToResume(draft, lib, app), job);
}

export function recordScore(app: Application, label: string, s: Pick<ScoreBreakdown, "alignment" | "readiness">): Application {
  const last = app.history[app.history.length - 1];
  if (last && last.alignment === s.alignment && last.readiness === s.readiness) return app;
  return { ...app, history: [...app.history, { at: Date.now(), label, alignment: s.alignment, readiness: s.readiness }].slice(-40) };
}

/**
 * Save a version of the resume with the application. Pass `exported`, the
 * exact resume that was written to a file, so the saved version is what was
 * downloaded even if the draft or library changed while the file was made.
 */
export function saveVersion(app: Application, lib: CareerLibrary, label: string, exported?: Resume): Application {
  if (!app.draft && !exported) return app;
  const resume = exported ?? draftToResume(app.draft!, lib, app);
  const s = scoreResume(resume, analyze(app));
  const version: ResumeVersion = { id: uid(), at: Date.now(), label, resume: structuredClone(resume), alignment: s.alignment, readiness: s.readiness };
  return { ...app, versions: [version, ...app.versions].slice(0, 20), updatedAt: Date.now() };
}

/** Sections worth walking through for this user and job. */
export function sectionsFor(draft: Draft, report: MatchReport): ResumeSection[] {
  const out: ResumeSection[] = ["summary", "experience", "skills"];
  if (draft.projects.length || report.projects.length) out.push("projects");
  out.push("education");
  return out;
}

// ---------------------------------------------------------------------------
// Targeted questions for the story step
// ---------------------------------------------------------------------------

export interface Suggestion {
  id: string;
  text: string;
  where: string;
  reason: string;
}

export interface Question {
  requirementId: string;
  requirement: string;
  kind: "required" | "preferred" | "responsibility";
  coverage: "partial" | "gap";
  prompt: string;
  hint: string;
  /** The skill this question is mostly about (pre-fills tags on new examples). */
  skills: string[];
  suggestions: Suggestion[];
}

const list = (xs: string[], joiner = "or") => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${joiner} ${xs[xs.length - 1]}` : xs[0] ?? "");

function promptFor(m: MatchReport["requirements"][number]): { prompt: string; hint: string } {
  const r = m.requirement;
  const missing = m.missingSkills.length ? m.missingSkills : r.skills;
  const listedOnly = m.evidence.some((e) => e.strength === "listed");
  const listed = [...new Set(m.evidence.filter((e) => e.strength === "listed" && e.skill).map((e) => e.skill!))];
  // "4+ years in product management": ask about roles, not a single anecdote.
  if (r.years != null && r.category !== "education")
    return {
      prompt: `The posting asks for “${r.text}”. Which of your roles or projects involved this?`,
      hint: "Pick an example below or describe one. If you're short of the years, strong examples still help.",
    };
  // Industries read better as "have you worked in…" than "have you used…".
  if (r.category === "skill" && missing.length && missing.every((x) => skillKind(x) === "domain"))
    return {
      prompt: `The employer would like experience in ${list(missing)}. Have you worked in ${missing.length > 1 ? "any of these" : "this area"} before?`,
      hint: "A job, client project, volunteer role or product you worked on in this area all count.",
    };
  switch (r.category) {
    case "education":
      return { prompt: `The posting mentions: “${r.text}”. Do you have this, or something equivalent?`, hint: "Add a degree, course or equivalent experience. If you don't have it, skip this. Many employers are flexible." };
    case "certification":
      return { prompt: `The posting mentions a certification: “${r.text}”. Do you hold it or a similar one?`, hint: "Only add certifications you actually hold, or note one you're working toward." };
    case "skill":
      if (listedOnly) return { prompt: `You list ${list(listed.length ? listed : missing, "and")} as ${(listed.length || missing.length) > 1 ? "skills" : "a skill"}. Can you share a time you used it?`, hint: "One sentence is enough: what you did, with what, and the result. Add a number if you have one." };
      if (m.coverage === "partial" && m.evidence.some((e) => e.strength === "related"))
        return { prompt: `The employer is looking for ${list(missing)}. You've used something related. Have you worked with ${list(missing)} directly?`, hint: "If you haven't, the related example can still help. Pick it below or skip." };
      return { prompt: `The employer is looking for experience with ${list(missing)}. Have you used ${missing.length > 1 ? "any of these" : "it"} in a previous role or a personal project?`, hint: "Describe what you did and what changed because of it. Side projects and coursework count." };
    case "soft":
      return { prompt: `They want someone who shows: “${r.text}”. Can you think of an example?`, hint: "A short story works well: the situation, what you did, and the outcome." };
    default:
      if (r.kind !== "responsibility")
        return { prompt: `The posting asks for: “${r.text}”. What have you done that shows this?`, hint: "Think about past jobs, volunteering or personal projects. Add a number if you can." };
      return { prompt: `The role involves: “${r.text}”. Have you done anything similar?`, hint: "Think about past jobs, volunteering or personal projects. Add a number if you can." };
  }
}

/**
 * Questions for requirements that are only partly covered or not covered,
 * required ones first. Each comes with existing achievements that might fit.
 */
export function storyQuestions(app: Application, lib: CareerLibrary, report: MatchReport, max = 8): Question[] {
  const order = { required: 0, responsibility: 1, preferred: 2 } as const;
  const items = allAchievements(lib).filter((x) => !app.rejected.includes(x.achievement.id));
  return [...report.clarify, ...report.gaps]
    .filter((m) => !app.skipped.includes(m.requirement.id) && !(app.confirmed[m.requirement.id]?.length))
    .sort((a, b) => order[a.requirement.kind] - order[b.requirement.kind] || (a.coverage === "partial" ? -1 : 1))
    .slice(0, max)
    .map((m) => {
      const fromEvidence: Suggestion[] = m.evidence.filter((e) => e.kind === "achievement").map((e) => ({ id: e.id, text: e.text, where: e.where, reason: e.reason }));
      const rt = tokenSet(m.requirement.text);
      const extra: Suggestion[] = items
        .filter((x) => !fromEvidence.some((f) => f.id === x.achievement.id))
        .map((x) => {
          const at = tokenSet(x.achievement.text);
          return { x, ov: overlap(rt, at), shared: sharedTokens(rt, at).length };
        })
        // Two shared meaningful words, so one generic word like "design" isn't enough.
        .filter((y) => y.ov >= 0.2 && y.shared >= 2)
        .sort((a, b) => b.ov - a.ov)
        .slice(0, 3)
        .map(({ x }) => ({ id: x.achievement.id, text: x.achievement.text, where: x.where, reason: "Might be relevant" }));
      const { prompt, hint } = promptFor(m);
      return {
        requirementId: m.requirement.id,
        requirement: m.requirement.text,
        kind: m.requirement.kind,
        coverage: m.coverage as "partial" | "gap",
        prompt,
        hint,
        skills: m.missingSkills.length ? m.missingSkills : m.requirement.skills,
        suggestions: [...fromEvidence, ...extra].slice(0, 4),
      };
    })
    // Two requirements can produce the same question ("You list Data Analysis…"); ask once.
    .filter((q, i, all) => all.findIndex((o) => o.prompt === q.prompt) === i);
}

// ---------------------------------------------------------------------------
// Section guidance
// ---------------------------------------------------------------------------

export interface SectionAdvice {
  strengths: string[];
  suggestions: string[];
  /** Requirements this section can help with. */
  requirements: string[];
}

const WEAK = /\b(responsible for|duties included|worked on|helped with|assisted with|involved in|tasked with)\b/i;

export function sectionAdvice(section: ResumeSection, draft: Draft, job: JobProfile, report: MatchReport, score: ScoreBreakdown): SectionAdvice {
  const strengths: string[] = [];
  const suggestions: string[] = [];
  const gapReqs = score.requirements.filter((r) => r.status !== "shown");
  switch (section) {
    case "summary": {
      const words = draft.summary.split(/\s+/).filter(Boolean).length;
      const named = job.requiredSkills.filter((s) => mentions(draft.summary, s));
      if (words >= 30 && words <= 90) strengths.push(`A readable length (${words} words).`);
      else if (!words) suggestions.push("Add two or three sentences: who you are, your experience and what you're strongest at.");
      else if (words < 30) suggestions.push(`At ${words} words it's quite short. Aim for 30 to 90.`);
      else suggestions.push(`At ${words} words it's long. Recruiters skim; aim for 30 to 90.`);
      if (named.length) strengths.push(`Mentions skills the job asks for: ${named.slice(0, 5).join(", ")}.`);
      const canAdd = report.matchingSkills.filter((s) => !mentions(draft.summary, s) && job.requiredSkills.includes(s)).slice(0, 3);
      if (canAdd.length) suggestions.push(`You have examples of ${canAdd.join(", ")}. Mention the most important one here.`);
      if (job.title && !mentions(`${draft.headline} ${draft.summary}`, job.title) && overlap(tokenSet(job.title), tokenSet(`${draft.headline} ${draft.summary}`)) < 0.5)
        suggestions.push(`The job title is “${job.title}”. If it honestly describes you, consider using similar wording in your headline.`);
      break;
    }
    case "experience": {
      const bullets = draft.roles.filter((r) => r.include).flatMap((r) => r.bullets.map((b) => b.text));
      const numbers = bullets.filter((b) => /\d|%|\$/.test(b)).length;
      const weak = bullets.filter((b) => WEAK.test(b));
      const verbs = bullets.filter((b) => ACTION_VERBS.has(b.split(/\s+/)[0]?.toLowerCase() ?? "")).length;
      if (bullets.length && numbers / bullets.length >= 0.4) strengths.push(`${numbers} of ${bullets.length} bullets include a measurable result.`);
      else if (bullets.length) suggestions.push(`${numbers} of ${bullets.length} bullets include a number. Add results where you can: time saved, people, money, percentages.`);
      if (weak.length) suggestions.push(`${weak.length} bullet${weak.length > 1 ? "s use" : " uses"} phrases like “responsible for”. Lead with what you did instead.`);
      if (bullets.length && verbs / bullets.length >= 0.75) strengths.push("Bullets start with clear action verbs.");
      const supported = score.requirements.filter((r) => r.status === "shown").length;
      if (supported) strengths.push(`Supports ${supported} of ${score.requirements.length} job requirements.`);
      const unused = report.achievements.filter((a) => a.located.owner.kind === "role" && !draft.roles.some((r) => r.bullets.some((b) => b.sourceId === a.located.achievement.id))).length;
      if (unused) suggestions.push(`${unused} relevant achievement${unused > 1 ? "s" : ""} from your library ${unused > 1 ? "aren't" : "isn't"} included yet.`);
      break;
    }
    case "skills": {
      const relevant = draft.skills.filter((s) => [...job.requiredSkills, ...job.preferredSkills].some((j) => j.toLowerCase() === canonicalSkill(s).toLowerCase()));
      if (relevant.length) strengths.push(`${relevant.length} skills match the posting: ${relevant.slice(0, 6).join(", ")}${relevant.length > 6 ? "…" : ""}.`);
      const evidenced = report.matchingSkills.filter((s) => !draft.skills.some((d) => canonicalSkill(d).toLowerCase() === s.toLowerCase()));
      if (evidenced.length) suggestions.push(`You have experience with ${evidenced.slice(0, 5).join(", ")} but ${evidenced.length > 1 ? "they're" : "it's"} not in this list.`);
      const firstFive = draft.skills.slice(0, 5).filter((s) => relevant.includes(s)).length;
      if (relevant.length >= 3 && firstFive < Math.min(3, relevant.length)) suggestions.push("Move the job-relevant skills to the front.");
      if (draft.skills.length > 25) suggestions.push(`${draft.skills.length} skills is a lot. A focused list of 10 to 20 reads better.`);
      break;
    }
    case "projects": {
      const included = draft.projects.filter((p) => p.include);
      if (included.length) strengths.push(`${included.length} project${included.length > 1 ? "s" : ""} included.`);
      const relevant = report.projects.filter((p) => !included.some((i) => i.projectId === p.project.id));
      if (relevant.length) suggestions.push(`${relevant.map((p) => p.project.name).join(", ")} relate${relevant.length === 1 ? "s" : ""} to this job. Consider including ${relevant.length === 1 ? "it" : "them"}.`);
      if (!draft.projects.length) suggestions.push("No projects in your library. That's fine; this section is optional.");
      break;
    }
    case "education": {
      const inc = draft.credentials.filter((c) => c.include);
      if (inc.length) strengths.push(`${inc.length} item${inc.length > 1 ? "s" : ""} listed.`);
      for (const e of [...job.education, ...job.certifications]) {
        const r = score.requirements.find((x) => x.text === e);
        if (r && r.status !== "shown") suggestions.push(`The posting mentions: “${e}”.`);
      }
      if (!inc.length) suggestions.push("Add education or certifications if you have them. Skip this if they're not relevant.");
      break;
    }
  }
  const sectionReqs = gapReqs
    .filter((r) => (section === "education" ? /degree|bachelor|master|certif|licen/i.test(r.text) : section === "skills" ? r.status === "missing" || r.status === "related" : section !== "projects"))
    .slice(0, 4)
    .map((r) => r.text);
  return { strengths, suggestions, requirements: sectionReqs };
}

/** "Improve this section": deterministic, reversible improvements using only the user's own content. */
export function improveSection(section: ResumeSection, draft: Draft, lib: CareerLibrary, job: JobProfile, report: MatchReport): Draft {
  const d: Draft = structuredClone(draft);
  const ranked = report.achievements.map((a) => a.located.achievement.id);
  const pos = (id?: string) => (id && ranked.includes(id) ? ranked.indexOf(id) : Number.MAX_SAFE_INTEGER);
  switch (section) {
    case "summary": {
      const s = suggestedSummary(lib, job, report);
      if (s) d.summary = s;
      break;
    }
    case "experience": {
      d.roles = d.roles.map((r, i) => {
        const role = lib.roles.find((x) => x.id === r.roleId);
        const have = new Set(r.bullets.map((b) => b.sourceId).filter(Boolean));
        const add = (role?.achievements ?? []).filter((a) => !have.has(a.id) && ranked.includes(a.id)).map((a) => bullet(a.text, a.id));
        const limit = i < 2 ? 6 : 4;
        const merged = [...r.bullets, ...add].map((b, idx) => ({ b, idx })).sort((a, b) => pos(a.b.sourceId) - pos(b.b.sourceId) || a.idx - b.idx).map((x) => x.b);
        return { ...r, bullets: merged.slice(0, Math.max(limit, r.bullets.length)) };
      });
      break;
    }
    case "skills": {
      const evidenced = report.matchingSkills.filter((s) => !d.skills.some((x) => canonicalSkill(x).toLowerCase() === s.toLowerCase()));
      d.skills = orderSkills(lib, job, report, [...d.skills, ...evidenced]);
      break;
    }
    case "projects": {
      const rel = new Set(report.projects.map((p) => p.project.id));
      d.projects = d.projects.map((p) => (rel.has(p.projectId) ? { ...p, include: true } : p));
      break;
    }
    case "education":
      d.credentials = d.credentials.map((c) => ({ ...c, include: true }));
      break;
  }
  return d;
}

export interface Improvement {
  draft: Draft;
  before: ScoreBreakdown;
  after: ScoreBreakdown;
}

/**
 * Try "Improve this section" and keep it only if it doesn't lower either
 * score and actually changes something. Returns null when the section
 * already makes the best use of the library.
 */
export function suggestImprovement(section: ResumeSection, draft: Draft, lib: CareerLibrary, app: Application, job: JobProfile, report: MatchReport): Improvement | null {
  const next = improveSection(section, draft, lib, job, report);
  if (JSON.stringify(next) === JSON.stringify(draft)) return null;
  const before = scoreDraft(draft, lib, app, job);
  const after = scoreDraft(next, lib, app, job);
  if (after.alignment < before.alignment || after.readiness < before.readiness) return null;
  if (after.alignment === before.alignment && after.readiness === before.readiness && section !== "skills" && section !== "experience") return null;
  return { draft: next, before, after };
}

/** Label for a role in pickers. */
export const draftRoleLabel = (r: DraftRole) => roleLabel(r);
