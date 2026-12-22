import {
  emptyLibrary,
  holdsNothing,
  isLibraryEmpty,
  isStatusTag,
  mergeLibraries,
  normalizeLibrary,
  statusOf,
  type CareerLibrary,
  type LetterPart,
} from "../lib/engine/career.ts";
import type { Application } from "../lib/engine/application.ts";
import { contentImportNote, isContentLibrary, libraryFromContentLibrary } from "../lib/engine/content-library.ts";
import { parseLetterText, parseResumeText } from "../lib/engine/import.ts";
import { backupProblem, makeBackup, mergeApplications, readBackup, restoreMessage } from "../lib/engine/backup.ts";
import {
  addAchievement,
  addCredential,
  addHeadline,
  addLetterParagraph,
  addProject,
  addRole,
  addSkills,
  addSummary,
  moveAchievement,
  removeAchievement,
  removeCredential,
  removeLetterParagraph,
  removeProject,
  removeRole,
  removeSkill,
  removeVariant,
  setProfile,
  setTagStatus,
  updateAchievement,
  updateCredential,
  updateLetterParagraph,
  updateProject,
  updateRole,
  updateVariant,
  type Tagged,
} from "../lib/engine/library-ops.ts";
import type { Field } from "../ui/FormDialog.tsx";
import type { ImportPreview } from "../ui/ImportPanel.tsx";
import type { MenuSection } from "../ui/menus.tsx";

/*
 * The Library screen's rules that aren't drawing: what it lists, each item's
 * menu, what a menu choice does, the forms, import, backup and erase. Shared
 * by the web screen and the iPhone app (bundled into its engine.js), so both
 * act the same. Menu ids: a line's id, "skill:<name>", "group:role:<id>",
 * "group:project:<id>" or "cred:<id>".
 */

export type Status = "ready" | "review" | "planned";
export type Filter = "all" | Status;
export type Kind = "achievement" | "summary" | "headline" | "letter";

export interface Line {
  id: string;
  kind: Kind;
  text: string;
  status: Status;
  wordings: number;
  part?: LetterPart;
  /** Has a {placeholder} other than {company} or {role} to fill in. */
  blanks: boolean;
}
export interface LineGroup {
  id: string;
  title: string;
  org: string;
  dates: string;
  lines: Line[];
}

export const STATUS_LABEL: Record<Status, string> = { ready: "Ready", review: "Needs review", planned: "Planned" };
export const PART_LABEL: Record<LetterPart, string> = { opening: "Opening", body: "Body", closing: "Closing" };

/** Ready and done are used; planned is planned; anything else is held for review. */
export const statusFrom = (tags: string[] | undefined): Status => {
  const s = statusOf(tags);
  return s == null || s === "ready" || s === "done" ? "ready" : s === "planned" ? "planned" : "review";
};

const BLANKS = /\{(?!(company|role|title|position)\})[a-z_]+\}/i;

export function libraryView(lib: CareerLibrary) {
  const line = (kind: Kind) => (x: { id: string; text: string; tags?: string[]; variants?: unknown[] }): Line => ({ id: x.id, kind, text: x.text, status: statusFrom(x.tags), wordings: 1 + (x.variants?.length ?? 0), blanks: BLANKS.test(x.text) });
  const dates = (a: string, b: string) => [a, b].filter(Boolean).join(" – ");
  const p = lib.profile;
  return {
    // Headlines, letter paragraphs or education alone are still something to look through.
    empty: isLibraryEmpty(lib) && !lib.headlines.length && !lib.letterParagraphs?.length && !lib.credentials.length,
    profile: { name: p.name, details: [p.email, p.phone, p.location, ...p.links].filter(Boolean) },
    roles: lib.roles.map((r): LineGroup => ({ id: r.id, title: r.title || "Untitled role", org: r.company || "No company", dates: dates(r.start, r.end), lines: r.achievements.map(line("achievement")) })),
    projects: lib.projects.map((p): LineGroup => ({ id: p.id, title: p.name || "Untitled project", org: p.description || "Project", dates: "", lines: p.achievements.map(line("achievement")) })),
    unassigned: lib.loose.map(line("achievement")),
    headlines: lib.headlines.map(line("headline")),
    summaries: lib.summaries.map(line("summary")),
    letter: (lib.letterParagraphs ?? []).map((x) => ({ ...line("letter")(x), part: x.part })),
    credentials: lib.credentials.map((c) => ({ id: c.id, kind: c.kind, text: [c.title, c.org, c.year].filter(Boolean).join(", "), status: statusFrom(c.tags) })),
    skills: lib.skills.map((name) => ({ name, status: statusFrom(lib.skillTags?.[name.toLowerCase()]) })),
  };
}
export type LibraryView = ReturnType<typeof libraryView>;

function findLine(v: LibraryView, id: string): { line: Line; where: "role" | "project" | "unassigned" | "other"; groupId?: string } | null {
  for (const g of v.roles) for (const l of g.lines) if (l.id === id) return { line: l, where: "role", groupId: g.id };
  for (const g of v.projects) for (const l of g.lines) if (l.id === id) return { line: l, where: "project", groupId: g.id };
  for (const l of v.unassigned) if (l.id === id) return { line: l, where: "unassigned" };
  for (const l of [...v.headlines, ...v.summaries, ...v.letter]) if (l.id === id) return { line: l, where: "other" };
  return null;
}

/** The filter chips with their counts. */
export function libraryFilters(v: LibraryView): { id: Filter; label: string; n: number }[] {
  const all = [...v.roles.flatMap((g) => g.lines), ...v.projects.flatMap((g) => g.lines), ...v.unassigned, ...v.headlines, ...v.summaries, ...v.letter];
  const count = (s: Status) => all.filter((l) => l.status === s).length + v.skills.filter((k) => k.status === s).length;
  return [
    { id: "all", label: "All", n: all.length + v.skills.length },
    { id: "ready", label: "Ready", n: count("ready") },
    { id: "review", label: "Needs review", n: count("review") },
    { id: "planned", label: "Planned", n: count("planned") },
  ];
}

/** "Nothing here yet." or "Nothing marked ready." */
export const emptyNote = (filter: Filter) => `Nothing ${filter === "all" ? "here yet" : `marked ${STATUS_LABEL[filter].toLowerCase()}`}.`;

/** What the menu for an item quotes at its top. */
export function menuLabel(v: LibraryView, menu: string): string {
  if (menu.startsWith("skill:")) return menu.slice(6);
  if (menu.startsWith("group:")) return [...v.roles, ...v.projects].find((g) => g.id === menu.split(":")[2])?.title ?? "";
  if (menu.startsWith("cred:")) return v.credentials.find((c) => `cred:${c.id}` === menu)?.text ?? "";
  return findLine(v, menu)?.line.text ?? "";
}

/** The menu for an item. */
export function libraryMenu(v: LibraryView, menu: string): MenuSection[] {
  const statuses = Object.keys(STATUS_LABEL) as Status[];
  if (menu.startsWith("skill:")) {
    const sk = v.skills.find((s) => s.name === menu.slice(6));
    return [
      { label: "Mark as", entries: statuses.map((s) => ({ action: `status:${s}`, label: STATUS_LABEL[s], disabled: sk?.status === s })) },
      { entries: [{ action: "remove", label: "Remove", danger: true }] },
    ];
  }
  if (menu.startsWith("group:")) {
    const kind = menu.split(":")[1];
    return [
      { entries: [{ action: "add", label: "Add a line" }, { action: "details", label: "Edit details" }] },
      { entries: [{ action: "remove", label: kind === "role" ? "Remove role" : "Remove project", danger: true }] },
    ];
  }
  if (menu.startsWith("cred:")) return [{ entries: [{ action: "details", label: "Edit" }] }, { entries: [{ action: "remove", label: "Remove", danger: true }] }];
  const at = findLine(v, menu);
  if (!at) return [];
  const out: MenuSection[] = [{ entries: [{ action: "edit", label: "Edit" }] }];
  if (at.line.kind === "letter") out.push({ label: "Use as", entries: (Object.keys(PART_LABEL) as LetterPart[]).map((part) => ({ action: `part:${part}`, label: PART_LABEL[part], disabled: at.line.part === part })) });
  out.push({ label: "Mark as", entries: statuses.map((s) => ({ action: `status:${s}`, label: STATUS_LABEL[s], disabled: at.line.status === s })) });
  if (at.where === "role" || at.where === "unassigned") {
    const roles = v.roles.filter((r) => r.id !== at.groupId);
    if (roles.length) out.push({ label: at.where === "unassigned" ? "Choose a role" : "Move to", entries: roles.map((r) => ({ action: `to:${r.id}`, label: `${r.org}, ${r.title}` })) });
  }
  out.push({ entries: [{ action: "remove", label: "Remove", danger: true }] });
  return out;
}

export type Form = { kind: "profile" } | { kind: "role" | "project" | "credential"; id?: string };

/** What a choice leads to: a change to save (with its toast and the item to focus), or something to open. */
export type Outcome =
  | { kind: "commit"; library: CareerLibrary; message: string; focus?: string }
  | { kind: "note"; message: string }
  | { kind: "edit"; id: string }
  | { kind: "add"; where: string }
  | { kind: "form"; form: Form }
  | { kind: "none" };

const tagged = (l: Line): Tagged => ({ kind: l.kind, id: l.id });

/** Mark everything that needs review as ready, once it's been checked (a resume import brings many lines at once). */
export function markReviewed(lib: CareerLibrary): Outcome {
  const v = libraryView(lib);
  const lines = [...v.roles.flatMap((g) => g.lines), ...v.projects.flatMap((g) => g.lines), ...v.unassigned, ...v.headlines, ...v.summaries, ...v.letter].filter((l) => l.status === "review");
  const skills = v.skills.filter((k) => k.status === "review");
  const n = lines.length + skills.length;
  if (!n) return { kind: "none" };
  let next = lib;
  for (const l of lines) next = setTagStatus(next, tagged(l), "ready");
  for (const k of skills) next = setTagStatus(next, { kind: "skill", skill: k.name }, "ready");
  return { kind: "commit", library: next, message: `${n} ${n === 1 ? "item" : "items"} marked ready. ${n === 1 ? "It" : "They"} can go on resumes now.` };
}

/** Do what a menu choice says. */
export function libraryAction(lib: CareerLibrary, menu: string, action: string): Outcome {
  if (menu.startsWith("skill:")) {
    const name = menu.slice(6);
    if (action === "remove") return { kind: "commit", library: removeSkill(lib, name), message: `${name} removed.` };
    if (action.startsWith("status:")) {
      const st = action.slice(7) as Status;
      return { kind: "commit", library: setTagStatus(lib, { kind: "skill", skill: name }, st), message: `${name} marked ${STATUS_LABEL[st].toLowerCase()}.` };
    }
    return { kind: "none" };
  }
  if (menu.startsWith("group:")) {
    const [, kind, gid] = menu.split(":");
    if (action === "add") return { kind: "add", where: `${kind}:${gid}` };
    if (action === "details") return { kind: "form", form: { kind: kind as "role" | "project", id: gid } };
    if (action === "remove") {
      const g = kind === "role" ? lib.roles.find((r) => r.id === gid) : lib.projects.find((x) => x.id === gid);
      const n = g?.achievements.length ?? 0;
      return { kind: "commit", library: kind === "role" ? removeRole(lib, gid) : removeProject(lib, gid), message: n ? `Removed. Its ${n === 1 ? "line is" : `${n} lines are`} kept under No employer yet.` : "Removed." };
    }
    return { kind: "none" };
  }
  if (menu.startsWith("cred:")) {
    const cid = menu.slice(5);
    if (action === "details") return { kind: "form", form: { kind: "credential", id: cid } };
    if (action === "remove") return { kind: "commit", library: removeCredential(lib, cid), message: "Removed." };
    return { kind: "none" };
  }
  const at = findLine(libraryView(lib), menu);
  if (!at) return { kind: "none" };
  const l = at.line;
  if (action === "edit") return { kind: "edit", id: menu };
  if (action.startsWith("part:")) {
    const part = action.slice(5) as LetterPart;
    const name = PART_LABEL[part].toLowerCase();
    return { kind: "commit", library: updateLetterParagraph(lib, menu, { part }), message: `Now used as ${name === "body" ? "a body paragraph" : `an ${name}`}.`, focus: menu };
  }
  if (action === "remove") {
    const next = l.kind === "achievement" ? removeAchievement(lib, l.id) : l.kind === "letter" ? removeLetterParagraph(lib, l.id) : removeVariant(lib, l.kind === "headline" ? "headlines" : "summaries", l.id);
    return { kind: "commit", library: next, message: "Removed from your library." };
  }
  if (action.startsWith("status:")) {
    const st = action.slice(7) as Status;
    return { kind: "commit", library: setTagStatus(lib, tagged(l), st), message: st === "ready" ? "Marked ready. It can go on resumes now." : `Marked ${STATUS_LABEL[st].toLowerCase()}. It stays out of resumes until it's ready.`, focus: menu };
  }
  if (action.startsWith("to:")) {
    const to = action.slice(3);
    const role = lib.roles.find((r) => r.id === to);
    return { kind: "commit", library: moveAchievement(lib, menu, { kind: "role", id: to }), message: `Moved to ${role?.company || "that role"}.`, focus: menu };
  }
  return { kind: "none" };
}

const clean = (t: string) => t.replace(/\s+/g, " ").trim();

/** Save an edited line. Nothing changes when the text is empty or the same. */
export function editLibraryLine(lib: CareerLibrary, id: string, text: string): Outcome {
  const at = findLine(libraryView(lib), id);
  const t = clean(text);
  if (!at || !t || t === at.line.text) return { kind: "none" };
  const l = at.line;
  const next = l.kind === "achievement" ? updateAchievement(lib, id, t) : l.kind === "letter" ? updateLetterParagraph(lib, id, { text: t }) : updateVariant(lib, l.kind === "headline" ? "headlines" : "summaries", id, t);
  return { kind: "commit", library: next, message: "Saved to your library.", focus: id };
}

/** Add a new line: `where` is "role:<id>", "project:<id>", "summary", "headline" or "letter". */
export function addLibraryLine(lib: CareerLibrary, where: string, text: string): Outcome {
  const t = clean(text);
  if (!t) return { kind: "none" };
  const [kind, gid] = where.split(":");
  const next =
    kind === "role" || kind === "project"
      ? addAchievement(lib, { kind, id: gid }, t).library
      : kind === "summary"
        ? addSummary(lib, t, "")
        : kind === "headline"
          ? addHeadline(lib, t, "")
          : addLetterParagraph(lib, t, "body");
  if (next === lib) return { kind: "note", message: "You already have one almost the same, so it wasn't added again." };
  return { kind: "commit", library: next, message: "Added to your library. It's marked ready." };
}

/** Add skills typed with commas between them. */
export function addLibrarySkills(lib: CareerLibrary, text: string): Outcome {
  const names = text.split(",").map((x) => x.trim()).filter(Boolean);
  if (!names.length) return { kind: "none" };
  return { kind: "commit", library: addSkills(lib, names), message: `${names.length === 1 ? names[0] : `${names.length} skills`} added.` };
}

/** A form's title, lead, button and fields. */
export function libraryForm(lib: CareerLibrary, form: Form): { title: string; lead?: string; submit: string; fields: Field[] } {
  if (form.kind === "profile") {
    const p = lib.profile;
    return {
      title: "Your details",
      lead: "The top of every resume and letter.",
      submit: "Save",
      fields: [
        { key: "name", label: "Name", value: p.name, required: true, autoComplete: "name" },
        { key: "email", label: "Email", value: p.email, type: "email", autoComplete: "email" },
        { key: "phone", label: "Phone", value: p.phone, type: "tel", autoComplete: "tel" },
        { key: "location", label: "Location", value: p.location, hint: "City and country, e.g. Cebu, Philippines" },
        { key: "links", label: "Links", value: p.links.join("\n"), type: "textarea", hint: "One per line: LinkedIn, GitHub, a portfolio" },
      ],
    };
  }
  if (form.kind === "role") {
    const r = lib.roles.find((x) => x.id === form.id);
    return {
      title: r ? "Edit role" : "Add a role",
      submit: r ? "Save" : "Add role",
      fields: [
        { key: "title", label: "Title", value: r?.title ?? "", required: true },
        { key: "company", label: "Company", value: r?.company ?? "", required: true, autoComplete: "organization" },
        { key: "start", label: "Start", value: r?.start ?? "", hint: "e.g. Mar 2021 or 2021" },
        { key: "end", label: "End", value: r?.end ?? "", hint: "Leave empty while you're there" },
        { key: "location", label: "Location", value: r?.location ?? "" },
      ],
    };
  }
  if (form.kind === "project") {
    const p = lib.projects.find((x) => x.id === form.id);
    return {
      title: p ? "Edit project" : "Add a project",
      submit: p ? "Save" : "Add project",
      fields: [
        { key: "name", label: "Name", value: p?.name ?? "", required: true },
        { key: "link", label: "Link", value: p?.link ?? "" },
        { key: "description", label: "What it is", value: p?.description ?? "", type: "textarea" },
      ],
    };
  }
  const c = lib.credentials.find((x) => x.id === form.id);
  return {
    title: c ? "Edit education or certification" : "Add education or a certification",
    submit: c ? "Save" : "Add",
    fields: [
      { key: "kind", label: "Kind", value: c?.kind ?? "education", type: "select", required: true, options: [{ value: "education", label: "Education" }, { value: "certification", label: "Certification" }] },
      { key: "title", label: "Degree or certificate", value: c?.title ?? "", required: true },
      { key: "org", label: "School or issuer", value: c?.org ?? "" },
      { key: "year", label: "Year", value: c?.year ?? "" },
    ],
  };
}

/** Save a form. */
export function saveLibraryForm(lib: CareerLibrary, form: Form, values: Record<string, string>): Outcome {
  const v = (k: string) => values[k] ?? "";
  if (form.kind === "profile") return { kind: "commit", library: setProfile(lib, { name: v("name"), email: v("email"), phone: v("phone"), location: v("location"), links: v("links").split(/\n|,/) }), message: "Your details are saved." };
  if (form.kind === "role") {
    const fields = { title: v("title"), company: v("company"), start: v("start"), end: v("end").trim() || (v("start").trim() ? "Present" : ""), location: v("location") };
    return form.id
      ? { kind: "commit", library: updateRole(lib, form.id, fields), message: "Role saved." }
      : { kind: "commit", library: addRole(lib, fields).library, message: `${v("company").trim()} added. Add what you did there.` };
  }
  if (form.kind === "project") {
    const fields = { name: v("name"), link: v("link"), description: v("description") };
    return form.id ? { kind: "commit", library: updateProject(lib, form.id, fields), message: "Project saved." } : { kind: "commit", library: addProject(lib, fields).library, message: `${v("name").trim()} added.` };
  }
  const fields = { kind: v("kind") === "certification" ? ("certification" as const) : ("education" as const), title: v("title"), org: v("org"), year: v("year") };
  return form.id ? { kind: "commit", library: updateCredential(lib, form.id, fields), message: "Saved." } : { kind: "commit", library: addCredential(lib, fields), message: `${v("title").trim()} added.` };
}

const MAX_BYTES = 5 * 1024 * 1024;

/** Read a career library file for the import preview. Nothing is saved until Import is pressed. */
export function readLibraryFile(text: string): { preview: ImportPreview; library: CareerLibrary | null } {
  const fail = (problem: string) => ({ preview: { ok: false, format: "", counts: [], statuses: {}, notes: [], problem }, library: null });
  if (text.length > MAX_BYTES) return fail("It's larger than 5 MB. A career library is usually well under 1 MB.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail("It isn't valid JSON.");
  }
  if (!isContentLibrary(data)) return fail('It isn\'t an Elevé career content library: "library_type" should be "eleve_career_content_library". The format guide shows what\'s expected.');
  const r = libraryFromContentLibrary(data);
  const lib = r.library;
  const lines = [...lib.roles.flatMap((x) => x.achievements), ...lib.projects.flatMap((x) => x.achievements), ...lib.loose];
  const version = (data as { schema_version?: unknown }).schema_version;
  return {
    library: lib,
    preview: {
      ok: true,
      format: `Elevé career content library${typeof version === "string" ? `, version ${version}` : ""}`,
      counts: [
        { label: "roles", n: lib.roles.length },
        { label: "resume lines", n: lines.length },
        { label: "extra wordings", n: lines.reduce((n, a) => n + a.variants.length, 0) },
        { label: "projects", n: lib.projects.length },
        { label: "lines with no employer", n: lib.loose.length },
        { label: "summaries and headlines", n: lib.summaries.length + lib.headlines.length },
        { label: "letter paragraphs", n: lib.letterParagraphs.length },
        { label: "skills", n: lib.skills.length },
        { label: "education and certifications", n: lib.credentials.length },
      ],
      statuses: r.statuses,
      notes: contentImportNote(r),
    },
  };
}

/**
 * Read a resume's text (from a PDF or Word file, read on the device) for the
 * import preview: its roles and lines, skills, education and summary. Nothing
 * is saved until Import is pressed; the result imports like a library file.
 */
/** Text read from a resume can be misread, so nothing from it is used until its owner has seen it. */
function heldForReview(lib: CareerLibrary): CareerLibrary {
  const hold = <T extends { tags?: string[] }>(x: T): T => ({ ...x, tags: ["status: review", ...(x.tags ?? []).filter((t) => !isStatusTag(t))] });
  const lines = <T extends { achievements: CareerLibrary["loose"] }>(x: T): T => ({ ...x, achievements: x.achievements.map(hold) });
  return {
    ...lib,
    roles: lib.roles.map(lines),
    projects: lib.projects.map(lines),
    loose: lib.loose.map(hold),
    headlines: lib.headlines.map(hold),
    summaries: lib.summaries.map(hold),
    letterParagraphs: lib.letterParagraphs.map(hold),
    skillTags: Object.fromEntries(lib.skills.map((s) => [s.toLowerCase(), ["status: review"]])),
  };
}

/** Read a resume's or a cover letter's text (from a PDF or Word file) for the import preview. */
export function readResumeText(text: string): { preview: ImportPreview; library: CareerLibrary | null } {
  const fail = (problem: string) => ({ preview: { ok: false, format: "", counts: [], statuses: {}, notes: [], problem }, library: null });
  if (text.trim().split(/\s+/).length < 30) return fail("Elevé couldn't read much text from it. If it's a scanned image, save it as a PDF with real text, or type your library in instead.");
  const letter = parseLetterText(text);
  if (letter) {
    const library = heldForReview({ ...emptyLibrary(), letterParagraphs: letter });
    return {
      library,
      preview: {
        ok: true,
        format: "a cover letter, read on this device",
        counts: [{ label: letter.length === 1 ? "cover letter paragraph" : "cover letter paragraphs", n: letter.length }],
        statuses: { review: letter.length },
        notes: ["Everything arrives marked Needs review and stays out of letters until you've checked it. Look for the old employer's name or role first, and write {company} or {role} in their place, so each letter names its own."],
      },
    };
  }
  const read = parseResumeText(text);
  const { unplaced } = read;
  const lib = heldForReview(read.library);
  const lines = [...lib.roles.flatMap((x) => x.achievements), ...lib.projects.flatMap((x) => x.achievements), ...lib.loose];
  if (!lib.roles.length && !lines.length && !lib.skills.length) return fail("Elevé couldn't find roles, lines or skills in it. Resumes with headings like Experience, Skills and Education read best.");
  const statuses: Record<string, number> = {};
  for (const a of lines) statuses[statusFrom(a.tags)] = (statuses[statusFrom(a.tags)] ?? 0) + 1;
  const notes = ["Read from the resume's text, so everything arrives marked Needs review and stays out of resumes until you've checked it. In your library, choose Needs review, look through it, then mark it ready."];
  if (unplaced.length) notes.push(`${unplaced.length} ${unplaced.length === 1 ? "line" : "lines"} had no clear place and ${unplaced.length === 1 ? "was" : "were"} left out, for example: “${unplaced[0].slice(0, 80)}”.`);
  return {
    library: lib,
    preview: {
      ok: true,
      format: "a resume, read on this device",
      counts: [
        { label: "roles", n: lib.roles.length },
        { label: "resume lines", n: lines.length },
        { label: "projects", n: lib.projects.length },
        { label: "summaries and headlines", n: lib.summaries.length + lib.headlines.length },
        { label: "skills", n: lib.skills.length },
        { label: "education and certifications", n: lib.credentials.length },
      ],
      statuses,
      notes,
    },
  };
}

/** Import a read library: as-is into an empty library, else merged without overwriting. */
export function importLibrary(current: CareerLibrary, incoming: CareerLibrary): Outcome {
  if (holdsNothing(current)) return { kind: "commit", library: normalizeLibrary(incoming), message: "Library imported." };
  const { library, report } = mergeLibraries(current, incoming);
  const paragraphs = report.letterParagraphsAdded ? ` and ${report.letterParagraphsAdded} cover letter ${report.letterParagraphsAdded === 1 ? "paragraph" : "paragraphs"}` : "";
  return { kind: "commit", library, message: `Merged into your library: ${report.achievementsAdded} new ${report.achievementsAdded === 1 ? "line" : "lines"}${paragraphs}, ${report.duplicatesSkipped} already there. Nothing was overwritten.` };
}

/** A backup of the library and every opportunity, with the file name to save it under. */
export function backupFile(library: CareerLibrary, apps: Application[], now: number = Date.now()): { name: string; text: string } {
  const data = makeBackup(library, apps, new Date(now));
  return { name: `eleve-backup-${data.exportedAt.slice(0, 10)}.json`, text: JSON.stringify(data, null, 2) };
}

/** Add a backup's library and opportunities to these, never overwriting newer ones. */
export function restoreFile(library: CareerLibrary, apps: Application[], text: string): { ok: true; library: CareerLibrary; apps: Application[]; changed: Application[]; message: string } | { ok: false; message: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, message: "That file isn't an Elevé backup: it isn't valid JSON." };
  }
  const contents = readBackup(data);
  if (!contents) return { ok: false, message: backupProblem(data) ?? "That file isn't an Elevé backup." };
  const merged = mergeApplications(apps, contents.applications);
  return {
    ok: true,
    library: mergeLibraries(library, contents.library).library,
    apps: merged.apps,
    changed: merged.apps.filter((a) => !apps.includes(a)),
    message: restoreMessage(contents, merged.added, merged.updated),
  };
}

/**
 * Put the opportunities back as they were before a restore (`before`), when the library's restore is undone. One changed
 * since the restore keeps its changes, and any other opportunity is left alone.
 */
export function undoRestoredApps(apps: Application[], before: Application[], restored: Application[]): Application[] {
  const was = new Map(before.map((a) => [a.id, a]));
  const came = new Map(restored.map((a) => [a.id, a]));
  return apps.flatMap((a) => {
    const r = came.get(a.id);
    if (!r || r.updatedAt !== a.updatedAt) return [a];
    const old = was.get(a.id);
    return old ? [old] : [];
  });
}

/** What Erase everything leaves: an empty library and no opportunities. */
export const ERASE_CONFIRM = "Erase your library, every opportunity, and your sign-in and API key from this device? Save a backup first if you might want them back. This can't be undone.";
export const erasedLibrary = (): CareerLibrary => emptyLibrary();
