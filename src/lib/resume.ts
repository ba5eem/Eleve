import type { Resume } from "./types.ts";

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

export function emptyResume(label = "Untitled resume"): Resume {
  const now = Date.now();
  return {
    id: uid(),
    label,
    createdAt: now,
    updatedAt: now,
    job: { title: "", company: "", url: "", posting: "", ignored: [] },
    basics: {
      name: "",
      headline: "",
      email: "",
      phone: "",
      location: "",
      links: [],
      summary: "",
    },
    experience: [],
    skills: [],
    education: [],
    sections: [],
  };
}

/** Deep copy with fresh ids so the copy can be edited independently. */
export function cloneResume(src: Resume, label?: string): Resume {
  const copy: Resume = structuredClone(src);
  const now = Date.now();
  copy.id = uid();
  copy.parentId = src.id;
  copy.label = label ?? `${src.label} (copy)`;
  copy.createdAt = now;
  copy.updatedAt = now;
  return copy;
}

/** Fill in any missing fields so older or hand-written JSON still loads. */
export function normalizeResume(input: Partial<Resume>): Resume {
  const base = emptyResume();
  const r = { ...base, ...input } as Resume;
  r.id = typeof input.id === "string" && input.id ? input.id : base.id;
  r.job = { ...base.job, ...(input.job ?? {}) };
  r.job.ignored = Array.isArray(r.job.ignored) ? r.job.ignored : [];
  r.basics = { ...base.basics, ...(input.basics ?? {}) };
  r.basics.links = Array.isArray(r.basics.links) ? r.basics.links : [];
  r.experience = (input.experience ?? []).map((e) => ({
    id: e.id || uid(),
    company: e.company ?? "",
    role: e.role ?? "",
    location: e.location ?? "",
    start: e.start ?? "",
    end: e.end ?? "",
    bullets: Array.isArray(e.bullets) ? e.bullets : [],
  }));
  r.skills = (input.skills ?? []).map((s) => ({
    id: s.id || uid(),
    name: s.name ?? "",
    items: Array.isArray(s.items) ? s.items : [],
  }));
  r.education = (input.education ?? []).map((e) => ({
    id: e.id || uid(),
    school: e.school ?? "",
    degree: e.degree ?? "",
    year: e.year ?? "",
  }));
  r.sections = (input.sections ?? []).map((s) => ({
    id: s.id || uid(),
    title: s.title ?? "",
    items: Array.isArray(s.items) ? s.items : [],
  }));
  return r;
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 60) || "resume"
  );
}

export function fileBaseName(r: Resume): string {
  const who = r.basics.name || "resume";
  const what = r.job.company || r.label;
  return slugify(`${who} ${what}`);
}
