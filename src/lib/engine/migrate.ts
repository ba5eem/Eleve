import type { Resume, Snippet } from "../types.ts";
import { normalizeResume } from "../resume.ts";
import { normalizeSnippet } from "../snippets.ts";
import { emptyLibrary, mergeLibraries, newAchievement, newVariant, sameRole, uniqueSkills, type CareerLibrary } from "./career.ts";
import { libraryFromResume } from "./import.ts";
import { createApplication, type Application, type Draft } from "./application.ts";
import { canonicalSkill } from "./skills.ts";
import { scoreResume } from "./score.ts";
import { parseJob } from "./job.ts";

/**
 * One-time migration from the first version of Elevé (a list of resume
 * versions plus a snippet library) to the career library + applications
 * model. The old data is left in storage untouched, so nothing is lost if
 * anything goes wrong.
 *
 * - The career library is built from every resume (most recently edited
 *   first), merging roles by company and title and skipping near-duplicate
 *   bullets.
 * - Each resume that had a job posting becomes an application whose draft is
 *   that resume, exactly as it was, kept as its first saved version.
 * - Saved snippets become summaries, headlines, achievements and skills.
 * - The fictional starter resume is skipped unless the user edited it.
 */

export interface LegacyData {
  resumes?: Partial<Resume>[];
  snippets?: Partial<Snippet>[];
}

export interface MigrationResult {
  library: CareerLibrary;
  applications: Application[];
  summary: { resumes: number; applications: number; snippets: number; achievements: number };
}

const SAMPLE_EMAIL = "alex.rivera@example.com";

export function isUntouchedSample(r: Resume): boolean {
  return r.basics.email === SAMPLE_EMAIL && r.label === "Master resume" && !r.job.posting.trim();
}

function draftFromResume(r: Resume, lib: CareerLibrary): Draft {
  return {
    headline: r.basics.headline,
    summary: r.basics.summary,
    roles: r.experience.map((e) => {
      const libRole = lib.roles.find((x) => sameRole(x, { company: e.company, title: e.role, start: e.start, end: e.end }));
      return {
        roleId: libRole?.id ?? e.id,
        title: e.role,
        company: e.company,
        location: e.location,
        start: e.start,
        end: e.end,
        include: true,
        bullets: e.bullets.filter((b) => b.trim()).map((text, i) => ({ id: `${e.id}-${i}`, text, sourceId: libRole?.achievements.find((a) => a.text === text)?.id })),
      };
    }),
    projects: [],
    skills: uniqueSkills(r.skills.flatMap((g) => g.items)),
    credentials: [
      ...r.education.map((e) => ({ id: e.id, kind: "education" as const, title: e.degree, org: e.school, year: e.year, include: true })),
      ...r.sections.filter((s) => /cert|licen/i.test(s.title)).flatMap((s) => s.items.map((item, i) => ({ id: `${s.id}-${i}`, kind: "certification" as const, title: item, org: "", year: "", include: true }))),
    ],
  };
}

export function migrateLegacy(data: LegacyData): MigrationResult {
  const resumes = (data.resumes ?? []).map((r) => normalizeResume(r)).filter((r) => !isUntouchedSample(r));
  const snippets = (data.snippets ?? []).map((s) => normalizeSnippet(s)).filter((s): s is Snippet => !!s);

  let library = emptyLibrary();
  const ordered = [...resumes].sort((a, b) => {
    // Resumes without a posting (master copies) first, then most recently edited.
    const ma = a.job.posting.trim() ? 1 : 0;
    const mb = b.job.posting.trim() ? 1 : 0;
    return ma - mb || b.updatedAt - a.updatedAt;
  });
  for (const r of ordered) library = mergeLibraries(library, libraryFromResume(r, "legacy")).library;

  for (const s of snippets) {
    if (s.kind === "summary" && !library.summaries.some((x) => x.text === s.text)) library.summaries.push(newVariant(s.text, s.context));
    else if (s.kind === "headline" && !library.headlines.some((x) => x.text === s.text)) library.headlines.push(newVariant(s.text, s.context));
    else if (s.kind === "skill") library.skills = uniqueSkills([...library.skills, canonicalSkill(s.text)]);
    else if (s.kind === "bullet") {
      const incoming = emptyLibrary();
      const role = library.roles.find((r) => s.context && s.context.toLowerCase().includes(r.company.toLowerCase()) && r.company);
      if (role) incoming.roles.push({ ...role, achievements: [newAchievement(s.text, "legacy")] });
      else incoming.loose.push(newAchievement(s.text, "legacy"));
      library = mergeLibraries(library, incoming).library;
    }
  }

  const applications: Application[] = resumes
    .filter((r) => r.job.posting.trim())
    .map((r) => {
      const base = createApplication(r.job.posting, r.id);
      const draft = draftFromResume(r, library);
      const s = scoreResume(r, parseJob(r.job.posting, r.job.ignored));
      const app: Application = {
        ...base,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        job: { title: r.job.title || base.job.title, company: r.job.company || base.job.company, url: r.job.url, posting: r.job.posting },
        ignored: r.job.ignored,
        step: "review",
        furthest: "review",
        draft,
        reviewed: ["summary", "experience", "skills", "education"],
        baseline: { alignment: s.alignment, readiness: s.readiness },
        history: [{ at: r.updatedAt, label: "Imported from an earlier version", alignment: s.alignment, readiness: s.readiness }],
        versions: [{ id: `${r.id}-v1`, at: r.updatedAt, label: "From an earlier version of Elevé", resume: r, alignment: s.alignment, readiness: s.readiness }],
      };
      return app;
    });

  return {
    library,
    applications,
    summary: {
      resumes: resumes.length,
      applications: applications.length,
      snippets: snippets.length,
      achievements: library.roles.reduce((n, r) => n + r.achievements.length, 0) + library.loose.length,
    },
  };
}

/** Read a Zustand-persisted JSON blob ({"state": {...}, "version": n}). */
export function readPersisted<T>(raw: string | null | undefined, key: string): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    const v = parsed?.state?.[key];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
