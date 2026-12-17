import { normalizeResume } from "../resume.ts";
import { normalizeLibrary, type CareerLibrary, type LetterPart } from "./career.ts";
import type { Letter, LetterBlock } from "./generate.ts";
import { migrateStatus, STEPS, type Application, type Draft, type Extra, type ResumeSection, type SentPacket, type Step } from "./application.ts";
import { migrateLegacy } from "./migrate.ts";

/**
 * Backup files, shared by the web and iPhone apps.
 *
 * - Version 3: as version 2. Applications may carry notes and the packet that
 *   was sent; statuses are Saved, Applied, Interviewing, Offer, Rejected and
 *   Withdrawn. The library may hold cover letter paragraphs.
 * - Version 2: { app: "eleve", version: 2, library: CareerLibrary, applications: Application[] }
 *   Older statuses are converted: draft and ready become Saved, closed becomes Rejected.
 * - Version 1: { app: "eleve", resumes: Resume[], library?: Snippet[] }, a bare
 *   array of resumes, or a single resume. These go through the same migration
 *   as first launch.
 *
 * Restoring merges into what is already on the device: nothing is removed.
 */

export interface BackupContents {
  format: "v3" | "v2" | "v1";
  library: CareerLibrary;
  applications: Application[];
  /** Resumes read from a version 1 backup (0 for version 2). */
  resumes: number;
  /** Damaged records that were left out. */
  skipped: number;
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
    credentials: arr<unknown>(input.credentials)
      .filter((c): c is Record<string, unknown> => isObj(c) && typeof c.title === "string" && (c.kind === "education" || c.kind === "certification"))
      .map((c) => ({ id: str(c.id, `c${String(c.title)}`), kind: c.kind as "education" | "certification", title: str(c.title), org: str(c.org), year: str(c.year), include: c.include !== false })),
  };
}

/** Make an application read from a file safe to load. Returns null if it has no id. */
export function normalizeApplication(input: unknown, now = Date.now(), skipped?: { count: number }): Application | null {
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
    status: migrateStatus(input.status),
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
    versions: arr<unknown>(input.versions).flatMap((v, i) => {
      if (!isObj(v) || !isResumeRecord(v.resume)) {
        if (skipped) skipped.count++;
        return [];
      }
      return [{ id: str(v.id, `${id}-v${i + 1}`), at: num(v.at, createdAt), label: str(v.label), resume: normalizeResume(v.resume), alignment: num(v.alignment, 0), readiness: num(v.readiness, 0) }];
    }),
  };
  if (Array.isArray(input.statusLog)) app.statusLog = arr<unknown>(input.statusLog).filter(isObj).map((s) => ({ status: migrateStatus(s.status), at: num(s.at, createdAt) }));
  if (typeof input.notes === "string" && input.notes) app.notes = input.notes;
  const letter = normalizeLetter(input.letter);
  if (letter) app.letter = letter;
  if (isObj(input.scans)) {
    const scans: NonNullable<Application["scans"]> = {};
    for (const k of ["resume", "letter"] as const) if (typeof input.scans[k] === "number" && Number.isFinite(input.scans[k])) scans[k] = Math.max(0, Math.min(100, Math.round(input.scans[k] as number)));
    if (scans.resume !== undefined || scans.letter !== undefined) app.scans = scans;
  }
  const sent = normalizeSent(input.sent, createdAt);
  if (sent) app.sent = sent;
  else if (input.sent != null && skipped) skipped.count++;
  if (Array.isArray(input.extras)) app.extras = arr<Extra>(input.extras).filter((e) => isObj(e) && typeof e.id === "string" && typeof e.text === "string");
  return app;
}

function normalizeLetter(input: unknown): Letter | null {
  if (!isObj(input) || !Array.isArray(input.blocks)) return null;
  const parts: LetterPart[] = ["opening", "body", "closing"];
  return {
    greeting: str(input.greeting),
    signoff: str(input.signoff),
    name: str(input.name),
    blocks: input.blocks.filter(isObj).filter((b) => typeof b.text === "string").map((b, i) => ({
      id: str(b.id, `block-${i + 1}`),
      part: oneOf<LetterPart>(b.part, parts, "body"),
      text: str(b.text),
      source: oneOf<LetterBlock["source"]>(b.source, ["library", "template", "resume"], "template"),
      ...(typeof b.sourceId === "string" ? { sourceId: b.sourceId } : {}),
    })),
  };
}

function normalizeSent(input: unknown, createdAt: number): SentPacket | null {
  if (!isObj(input) || !isResumeRecord(input.resume)) return null;
  return {
    at: num(input.at, createdAt),
    via: str(input.via),
    resume: normalizeResume(input.resume),
    letter: str(input.letter),
    alignment: num(input.alignment, 0),
    readiness: num(input.readiness, 0),
  };
}

/** The newest backup format this code reads and writes. */
export const BACKUP_VERSION = 3;

/** A backup file's contents, ready to save. */
export function makeBackup(library: CareerLibrary, applications: Application[], now = new Date()) {
  return { app: "eleve", version: BACKUP_VERSION, exportedAt: now.toISOString(), library, applications };
}

/** Older resumes may omit sections, but any supplied section must be usable. */
function isResumeRecord(input: unknown): input is Parameters<typeof normalizeResume>[0] {
  if (!isObj(input)) return false;
  const strings = (value: unknown) => value == null || Array.isArray(value) && value.every((item) => typeof item === "string");
  const validFields = (value: unknown, fields: string[]) =>
    isObj(value) && fields.every((field) => value[field] == null || typeof value[field] === "string");
  const basics = input.basics;
  if (basics != null && (!isObj(basics) ||
      !validFields(basics, ["name", "email", "phone", "location", "headline", "summary"]) ||
      !strings(basics.links))) return false;
  if (input.job != null && !validFields(input.job, ["title", "company", "url", "posting"])) return false;
  for (const [section, fields, list] of [
    ["experience", ["company", "role", "location", "start", "end"], "bullets"],
    ["skills", ["name"], "items"],
    ["education", ["school", "degree", "year"], ""],
    ["sections", ["title"], "items"],
  ] as const) {
    const items = input[section];
    if (items == null) continue;
    if (!Array.isArray(items) || !items.every((item) =>
      isObj(item) && validFields(item, ["id", ...fields]) && (!list || strings(item[list])))) return false;
  }
  return true;
}

const looksLikeResume = (v: unknown) => isObj(v) && isObj(v.basics) && isResumeRecord(v);
const looksLikeSnippet = (v: unknown) => isObj(v) && typeof v.text === "string" && typeof v.kind === "string";

/**
 * Why a parsed file can't be restored, in plain language, or null when it can.
 * Checked before anything is read, so a refused file changes nothing.
 */
export function backupProblem(data: unknown): string | null {
  if (isObj(data) && "app" in data && data.app !== "eleve") return "That file isn't an Elevé backup.";
  if (isObj(data) && "version" in data && (typeof data.version !== "number" || !Number.isInteger(data.version))) return "That backup's version isn't one Elevé knows.";
  if (isObj(data) && typeof data.version === "number" && data.version > BACKUP_VERSION) return "That backup was made by a newer version of Elevé. Update the app, then restore it.";
  if (isObj(data) && (data.version === 2 || data.version === 3)) {
    if (data.app !== "eleve" && (!isObj(data.library) || data.library.version !== 2 || !Array.isArray(data.library.roles))) return "That file isn't an Elevé backup.";
    if (!isObj(data.library)) return "That backup has no career library in it.";
    if ("applications" in data && !Array.isArray(data.applications)) return "That backup's applications are damaged.";
    return null;
  }
  if (isObj(data) && typeof data.version === "number" && data.version !== 1) return "That backup's version isn't one Elevé knows.";
  // Version 1: { app, resumes, library: snippets }, a bare list of resumes, or one resume.
  if (Array.isArray(data)) return data.length && data.some(looksLikeResume) ? null : "That file isn't an Elevé backup.";
  if (!isObj(data)) return "That file isn't an Elevé backup.";
  if (looksLikeResume(data)) return null;
  const resumes = Array.isArray(data.resumes) ? data.resumes : null;
  const snippets = Array.isArray(data.library) ? data.library : null;
  // A version 2 library without its markers: hand-edited or from an early build.
  if (!resumes && !snippets && isObj(data.library) && Array.isArray(data.library.roles) && (data.app === "eleve" || data.library.version === 2)) return null;
  if (data.app !== "eleve") return "That file isn't an Elevé backup.";
  if (!resumes?.some(looksLikeResume) && !snippets?.some(looksLikeSnippet)) return "That backup is empty or damaged.";
  return null;
}

/**
 * Read a parsed backup file. Returns null when it can't be restored
 * (`backupProblem` says why). Version 1 backups (where "library" is a list of
 * snippets) are migrated. Damaged records inside an otherwise good backup are
 * dropped and counted in `skipped`.
 */
export function readBackup(data: unknown): BackupContents | null {
  if (backupProblem(data)) return null;
  if (isObj(data) && isObj(data.library)) {
    const skipped = { count: 0 };
    const library = normalizeLibrary(data.library, skipped);
    const raw = arr<unknown>(data.applications);
    const applications = raw.map((a) => normalizeApplication(a, Date.now(), skipped)).filter((a): a is Application => !!a);
    return { format: isObj(data) && data.version === 3 ? "v3" : "v2", library, applications, resumes: 0, skipped: skipped.count + raw.length - applications.length };
  }
  const list = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.resumes) ? data.resumes : isObj(data) && isObj(data.basics) ? [data] : [];
  const resumes = list.filter(looksLikeResume);
  const snippetList = isObj(data) && Array.isArray(data.library) ? data.library : [];
  const snippets = snippetList.filter(looksLikeSnippet);
  const result = migrateLegacy({ resumes, snippets });
  return { format: "v1", library: result.library, applications: result.applications, resumes: result.summary.resumes, skipped: list.length - resumes.length + snippetList.length - snippets.length };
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
  const skipped = b.skipped ? ` ${plural(b.skipped, "damaged record")} couldn't be read and ${b.skipped === 1 ? "was" : "were"} left out.` : "";
  return `${head}${parts.length ? ` and ${parts.join(", ")}` : ""}.${skipped}`;
}
