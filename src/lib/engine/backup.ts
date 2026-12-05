import { normalizeResume } from "../resume.ts";
import { normalizeLibrary, type CareerLibrary } from "./career.ts";
import { STATUSES, STEPS, type Application, type AppStatus, type Draft, type Extra, type ResumeSection, type Step } from "./application.ts";
import { migrateLegacy } from "./migrate.ts";

/**
 * Backup files, shared by the web and iPhone apps.
 *
 * - Version 2: { app: "eleve", version: 2, library: CareerLibrary, applications: Application[] }
 * - Version 1: { app: "eleve", resumes: Resume[], library?: Snippet[] }, a bare
 *   array of resumes, or a single resume. These go through the same migration
 *   as first launch.
 *
 * Restoring merges into what is already on the device: nothing is removed.
 */

export interface BackupContents {
  format: "v2" | "v1";
  library: CareerLibrary;
  applications: Application[];
  /** Resumes read from a version 1 backup (0 for version 2). */
  resumes: number;
}

const SECTIONS: ResumeSection[] = ["summary", "experience", "skills", "projects", "education"];
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const num = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);

function normalizeDraft(input: unknown): Draft | null {
  if (!isObj(input)) return null;
  const bullets = (v: unknown) => arr<unknown>(v).filter(isObj).map((b, i) => ({ id: str(b.id, `b${i}`), text: str(b.text), ...(typeof b.sourceId === "string" ? { sourceId: b.sourceId } : {}) }));
  return {
    headline: str(input.headline),
    summary: str(input.summary),
    roles: arr<unknown>(input.roles)
      .filter(isObj)
      .map((r) => ({ roleId: str(r.roleId), title: str(r.title), company: str(r.company), location: str(r.location), start: str(r.start), end: str(r.end), include: r.include !== false, bullets: bullets(r.bullets) })),
    projects: arr<unknown>(input.projects)
      .filter(isObj)
      .map((p) => ({ projectId: str(p.projectId), name: str(p.name), link: str(p.link), description: str(p.description), include: p.include !== false, bullets: bullets(p.bullets) })),
    skills: arr<unknown>(input.skills).filter((s): s is string => typeof s === "string"),
    credentials: arr<Draft["credentials"][number]>(input.credentials).filter(isObj).map((c) => ({ ...c, include: c.include !== false })),
  };
}

/** Make an application read from a file safe to load. Returns null if it has no id. */
export function normalizeApplication(input: unknown, now = Date.now()): Application | null {
  if (!isObj(input)) return null;
  const id = str(input.id).trim();
  if (!id) return null;
  const job = isObj(input.job) ? input.job : {};
  const steps = STEPS.map((s) => s.id);
  const step = oneOf<Step>(input.step, steps, "job");
  const furthest = oneOf<Step>(input.furthest, steps, step);
  const confirmed: Record<string, string[]> = {};
  if (isObj(input.confirmed)) for (const [k, v] of Object.entries(input.confirmed)) confirmed[k] = arr<unknown>(v).filter((x): x is string => typeof x === "string");
  const createdAt = num(input.createdAt, now);
  const app: Application = {
    id,
    createdAt,
    updatedAt: num(input.updatedAt, createdAt),
    status: oneOf<AppStatus>(input.status, STATUSES.map((s) => s.id), "draft"),
    step,
    furthest: steps.indexOf(furthest) < steps.indexOf(step) ? step : furthest,
    job: { title: str(job.title), company: str(job.company), url: str(job.url), posting: str(job.posting) },
    ignored: arr<unknown>(input.ignored).filter((x): x is string => typeof x === "string"),
    confirmed,
    rejected: arr<unknown>(input.rejected).filter((x): x is string => typeof x === "string"),
    skipped: arr<unknown>(input.skipped).filter((x): x is string => typeof x === "string"),
    draft: normalizeDraft(input.draft),
    section: oneOf<ResumeSection>(input.section, SECTIONS, "summary"),
    reviewed: arr<unknown>(input.reviewed).filter((x): x is ResumeSection => SECTIONS.includes(x as ResumeSection)),
    baseline: isObj(input.baseline) ? { alignment: num(input.baseline.alignment, 0), readiness: num(input.baseline.readiness, 0) } : null,
    history: arr<unknown>(input.history)
      .filter(isObj)
      .map((h) => ({ at: num(h.at, createdAt), label: str(h.label), alignment: num(h.alignment, 0), readiness: num(h.readiness, 0) })),
    versions: arr<unknown>(input.versions)
      .filter((v): v is Record<string, unknown> => isObj(v) && isObj(v.resume))
      .map((v, i) => ({ id: str(v.id, `${id}-v${i + 1}`), at: num(v.at, createdAt), label: str(v.label), resume: normalizeResume(v.resume as never), alignment: num(v.alignment, 0), readiness: num(v.readiness, 0) })),
  };
  if (Array.isArray(input.statusLog)) app.statusLog = arr<unknown>(input.statusLog).filter(isObj).map((s) => ({ status: oneOf<AppStatus>(s.status, STATUSES.map((x) => x.id), "draft"), at: num(s.at, createdAt) }));
  if (Array.isArray(input.extras)) app.extras = arr<Extra>(input.extras).filter((e) => isObj(e) && typeof e.id === "string" && typeof e.text === "string");
  return app;
}

/**
 * Read a parsed backup file. Returns null when it is not an Elevé backup.
 * Version 1 backups (where "library" is a list of snippets) are migrated.
 */
export function readBackup(data: unknown): BackupContents | null {
  if (isObj(data) && isObj(data.library)) {
    return {
      format: "v2",
      library: normalizeLibrary(data.library),
      applications: arr<unknown>(data.applications).map((a) => normalizeApplication(a)).filter((a): a is Application => !!a),
      resumes: 0,
    };
  }
  const resumes = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.resumes) ? data.resumes : isObj(data) && isObj(data.basics) ? [data] : null;
  const snippets = isObj(data) && Array.isArray(data.library) ? data.library : [];
  if (!resumes && !snippets.length) return null;
  const result = migrateLegacy({ resumes: (resumes ?? []).filter(isObj), snippets: snippets.filter(isObj) });
  return { format: "v1", library: result.library, applications: result.applications, resumes: result.summary.resumes };
}

/**
 * Add incoming applications to the ones on the device. An application already
 * there is replaced only when the incoming copy was changed more recently.
 */
export function mergeApplications(current: Application[], incoming: Application[]): { apps: Application[]; added: number; updated: number } {
  const byId = new Map(current.map((a) => [a.id, a]));
  const fresh: Application[] = [];
  const seen = new Set<string>();
  let updated = 0;
  for (const a of incoming) {
    if (!a?.id || seen.has(a.id)) continue;
    seen.add(a.id);
    const have = byId.get(a.id);
    if (!have) fresh.push(a);
    else if (a.updatedAt > have.updatedAt) {
      byId.set(a.id, a);
      updated++;
    }
  }
  return { apps: [...fresh, ...current.map((a) => byId.get(a.id)!)], added: fresh.length, updated };
}

/** Plain-language summary of a restore, shown on both platforms. */
export function restoreMessage(b: BackupContents, added: number, updated: number): string {
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const head = b.format === "v1" ? `Imported ${plural(b.resumes, "resume")} into your career library` : "Restored your career library";
  const parts = [added && `added ${plural(added, "application")}`, updated && `updated ${plural(updated, "application")}`].filter(Boolean);
  return `${head}${parts.length ? ` and ${parts.join(", ")}` : ""}.`;
}
