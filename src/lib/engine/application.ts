import type { Letter } from "./generate.ts";
import type { Resume } from "../types.ts";
import { uid } from "../resume.ts";
import { ACTION_VERBS } from "../ats.ts";
import {
  sortRoles,
  uniqueSkills,
  yearsOfExperience,
  type CareerLibrary,
  type Credential,
} from "./career.ts";
import { parseJob, type JobProfile } from "./job.ts";
import { matchCareer, type MatchReport } from "./match.ts";
import { canonicalSkill } from "./skills.ts";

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

export interface Extra {
  id: string;
  text: string;
  requirementId: string;
  target: { kind: "role"; id: string } | { kind: "project"; id: string } | { kind: "loose" };
}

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

// ---------------------------------------------------------------------------
// Building the draft
// ---------------------------------------------------------------------------

const bullet = (text: string, sourceId?: string): DraftBullet => ({ id: uid(), text, sourceId });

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
