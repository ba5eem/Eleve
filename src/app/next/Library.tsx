"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isLibraryEmpty, mergeLibraries, normalizeLibrary, statusOf, type CareerLibrary } from "@/lib/engine/career";
import { contentImportNote, isContentLibrary, libraryFromContentLibrary } from "@/lib/engine/content-library";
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
} from "@/lib/engine/library-ops";
import type { LetterPart } from "@/lib/engine/career";
import { FormDialog, type Field } from "@/ui/FormDialog";
import { EditLine } from "@/ui/EditLine";
import { ImportPanel, type ImportPreview } from "@/ui/ImportPanel";
import { ItemMenu, ItemSheet, type MenuSection } from "@/ui/menus";
import { useCareer } from "@/app-state/store";

/* The library on real data: what Elevé can put on a resume or letter. */

type Status = "ready" | "review" | "planned";
type Filter = "all" | Status;
type Kind = "achievement" | "summary" | "headline" | "letter";

interface Line {
  id: string;
  kind: Kind;
  text: string;
  status: Status;
  wordings: number;
  part?: LetterPart;
}
interface LineGroup {
  id: string;
  title: string;
  org: string;
  dates: string;
  lines: Line[];
}

const STATUS: Record<Status, { label: string; cls: string }> = {
  ready: { label: "Ready", cls: "tag tag--good" },
  review: { label: "Needs review", cls: "tag tag--warn" },
  planned: { label: "Planned", cls: "tag tag--out" },
};

/** Ready and done are used; planned is planned; anything else is held for review. */
const statusFrom = (tags: string[] | undefined): Status => {
  const s = statusOf(tags);
  return s == null || s === "ready" || s === "done" ? "ready" : s === "planned" ? "planned" : "review";
};

function view(lib: CareerLibrary) {
  const line = (kind: Kind) => (x: { id: string; text: string; tags?: string[]; variants?: unknown[] }): Line => ({ id: x.id, kind, text: x.text, status: statusFrom(x.tags), wordings: 1 + (x.variants?.length ?? 0) });
  const dates = (a: string, b: string) => [a, b].filter(Boolean).join(" – ");
  return {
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
type View = ReturnType<typeof view>;

function findLine(v: View, id: string): { line: Line; where: "role" | "project" | "unassigned" | "other"; groupId?: string } | null {
  for (const g of v.roles) for (const l of g.lines) if (l.id === id) return { line: l, where: "role", groupId: g.id };
  for (const g of v.projects) for (const l of g.lines) if (l.id === id) return { line: l, where: "project", groupId: g.id };
  for (const l of v.unassigned) if (l.id === id) return { line: l, where: "unassigned" };
  for (const l of [...v.headlines, ...v.summaries, ...v.letter]) if (l.id === id) return { line: l, where: "other" };
  return null;
}

const tagged = (l: Line): Tagged => ({ kind: l.kind, id: l.id });

function editLine(lib: CareerLibrary, l: Line, text: string): CareerLibrary {
  if (l.kind === "achievement") return updateAchievement(lib, l.id, text);
  if (l.kind === "letter") return updateLetterParagraph(lib, l.id, { text });
  return updateVariant(lib, l.kind === "headline" ? "headlines" : "summaries", l.id, text);
}
function removeLine(lib: CareerLibrary, l: Line): CareerLibrary {
  if (l.kind === "achievement") return removeAchievement(lib, l.id);
  if (l.kind === "letter") return removeLetterParagraph(lib, l.id);
  return removeVariant(lib, l.kind === "headline" ? "headlines" : "summaries", l.id);
}

type Form = { kind: "profile" } | { kind: "role" | "project" | "credential"; id?: string };
const PART_LABEL: Record<LetterPart, string> = { opening: "Opening", body: "Body", closing: "Closing" };

function formFor(lib: CareerLibrary, form: Form): { title: string; lead?: string; submit: string; fields: Field[] } {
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

function saveForm(lib: CareerLibrary, form: Form, v: Record<string, string>): { library: CareerLibrary; message: string } {
  if (form.kind === "profile") return { library: setProfile(lib, { name: v.name, email: v.email, phone: v.phone, location: v.location, links: v.links.split(/\n|,/) }), message: "Your details are saved." };
  if (form.kind === "role") {
    const fields = { title: v.title, company: v.company, start: v.start, end: v.end.trim() || (v.start.trim() ? "Present" : ""), location: v.location };
    return form.id ? { library: updateRole(lib, form.id, fields), message: "Role saved." } : { library: addRole(lib, fields).library, message: `${v.company.trim()} added. Add what you did there.` };
  }
  if (form.kind === "project") {
    const fields = { name: v.name, link: v.link, description: v.description };
    return form.id ? { library: updateProject(lib, form.id, fields), message: "Project saved." } : { library: addProject(lib, fields).library, message: `${v.name.trim()} added.` };
  }
  const fields = { kind: v.kind === "certification" ? ("certification" as const) : ("education" as const), title: v.title, org: v.org, year: v.year };
  return form.id ? { library: updateCredential(lib, form.id, fields), message: "Saved." } : { library: addCredential(lib, fields), message: `${v.title.trim()} added.` };
}

const MAX_BYTES = 5 * 1024 * 1024;

/** Read a file for the import preview. Nothing is saved until Import is pressed. */
function readFile(text: string): { preview: ImportPreview; library: CareerLibrary | null } {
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

export function LibraryScreen({ active, narrow }: { active: boolean; narrow: boolean }) {
  const library = useCareer((s) => s.library);
  const replaceLibrary = useCareer((s) => s.replaceLibrary);
  const v = useMemo(() => view(library), [library]);
  const [history, setHistory] = useState<CareerLibrary[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [menu, setMenu] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  /** Where a new line is being typed: "role:<id>", "project:<id>", "summary", "headline" or "letter". */
  const [adding, setAdding] = useState<string | null>(null);
  const [skillText, setSkillText] = useState("");
  const [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef(history);
  historyRef.current = history;
  const parsed = useRef<CareerLibrary | null>(null);

  const commit = (next: CareerLibrary, text: string) => {
    const cur = useCareer.getState().library;
    if (next === cur) return;
    setHistory((h) => [...h.slice(-49), cur]);
    replaceLibrary(next);
    setToast({ text, undo: true });
  };
  const undo = useCallback(() => {
    const h = historyRef.current;
    if (!h.length) return;
    replaceLibrary(h[h.length - 1]);
    setHistory(h.slice(0, -1));
    setToast({ text: "Change undone.", undo: false });
  }, [replaceLibrary]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!active) return setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !["TEXTAREA", "INPUT"].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, undo]);

  const focusLine = (id: string) => window.requestAnimationFrame(() => stageRef.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`)?.focus());

  const sections = useMemo((): MenuSection[] => {
    if (!menu) return [];
    if (menu.startsWith("skill:")) {
      const name = menu.slice(6);
      const sk = v.skills.find((s) => s.name === name);
      return [
        { label: "Mark as", entries: (Object.keys(STATUS) as Status[]).map((s) => ({ action: `status:${s}`, label: STATUS[s].label, disabled: sk?.status === s })) },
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
    if (at.line.kind === "letter")
      out.push({ label: "Use as", entries: (Object.keys(PART_LABEL) as LetterPart[]).map((part) => ({ action: `part:${part}`, label: PART_LABEL[part], disabled: at.line.part === part })) });
    out.push({ label: "Mark as", entries: (Object.keys(STATUS) as Status[]).map((s) => ({ action: `status:${s}`, label: STATUS[s].label, disabled: at.line.status === s })) });
    if (at.where === "role" || at.where === "unassigned") {
      const roles = v.roles.filter((r) => r.id !== at.groupId);
      if (roles.length) out.push({ label: at.where === "unassigned" ? "Choose a role" : "Move to", entries: roles.map((r) => ({ action: `to:${r.id}`, label: `${r.org}, ${r.title}` })) });
    }
    out.push({ entries: [{ action: "remove", label: "Remove", danger: true }] });
    return out;
  }, [menu, v]);

  const act = (action: string) => {
    const id = menu!;
    setMenu(null);
    const cur = useCareer.getState().library;
    if (id.startsWith("skill:")) {
      const name = id.slice(6);
      if (action === "remove") commit(removeSkill(cur, name), `${name} removed.`);
      else if (action.startsWith("status:")) {
        const st = action.slice(7) as Status;
        commit(setTagStatus(cur, { kind: "skill", skill: name }, st), `${name} marked ${STATUS[st].label.toLowerCase()}.`);
      }
      return;
    }
    if (id.startsWith("group:")) {
      const [, kind, gid] = id.split(":");
      if (action === "add") return setAdding(`${kind}:${gid}`);
      if (action === "details") return setForm({ kind: kind as "role" | "project", id: gid });
      if (action === "remove") {
        const g = kind === "role" ? cur.roles.find((r) => r.id === gid) : cur.projects.find((x) => x.id === gid);
        const n = g?.achievements.length ?? 0;
        return commit(kind === "role" ? removeRole(cur, gid) : removeProject(cur, gid), n ? `Removed. Its ${n === 1 ? "line is" : `${n} lines are`} kept under No employer yet.` : "Removed.");
      }
      return;
    }
    if (id.startsWith("cred:")) {
      const cid = id.slice(5);
      if (action === "details") return setForm({ kind: "credential", id: cid });
      if (action === "remove") return commit(removeCredential(cur, cid), "Removed.");
      return;
    }
    const at = findLine(view(cur), id);
    if (!at) return;
    if (action === "edit") return setEditing(id);
    if (action.startsWith("part:")) {
      const part = action.slice(5) as LetterPart;
      commit(updateLetterParagraph(cur, id, { part }), `Now used as ${PART_LABEL[part].toLowerCase() === "body" ? "a body paragraph" : `an ${PART_LABEL[part].toLowerCase()}`}.`);
      return focusLine(id);
    }
    if (action === "remove") return commit(removeLine(cur, at.line), "Removed from your library.");
    if (action.startsWith("status:")) {
      const st = action.slice(7) as Status;
      commit(setTagStatus(cur, tagged(at.line), st), st === "ready" ? "Marked ready. It can go on resumes now." : `Marked ${STATUS[st].label.toLowerCase()}. It stays out of resumes until it's ready.`);
      return focusLine(id);
    }
    if (action.startsWith("to:")) {
      const to = action.slice(3);
      const role = cur.roles.find((r) => r.id === to);
      commit(moveAchievement(cur, id, { kind: "role", id: to }), `Moved to ${role?.company || "that role"}.`);
      return focusLine(id);
    }
  };

  const show = (s: Status) => filter === "all" || filter === s;
  const all = [...v.roles.flatMap((g) => g.lines), ...v.projects.flatMap((g) => g.lines), ...v.unassigned, ...v.headlines, ...v.summaries, ...v.letter];
  const count = (s: Status) => all.filter((l) => l.status === s).length + v.skills.filter((k) => k.status === s).length;

  const line = (l: Line) => {
    if (!show(l.status)) return null;
    if (editing === l.id)
      return (
        <EditLine
          key={l.id}
          id={l.id}
          text={l.text}
          bullet={false}
          onSave={(t) => {
            setEditing(null);
            const clean = t.replace(/\s+/g, " ").trim();
            if (clean && clean !== l.text) commit(editLine(useCareer.getState().library, l, clean), "Saved to your library.");
            focusLine(l.id);
          }}
          onCancel={() => {
            setEditing(null);
            focusLine(l.id);
          }}
        />
      );
    return (
      <div
        key={l.id}
        data-item={l.id}
        role="button"
        tabIndex={0}
        aria-haspopup="menu"
        aria-expanded={menu === l.id}
        className={`lib-line${menu === l.id ? " is-selected" : ""}`}
        onClick={() => setMenu(l.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setMenu(l.id);
          }
        }}
      >
        <span className="lib-line__text">{l.text}</span>
        <span className="lib-line__meta">
          <span className={STATUS[l.status].cls}>{STATUS[l.status].label}</span>
          {l.part && <span className="tag tag--out">{PART_LABEL[l.part]}</span>}
          {l.wordings > 1 && <span className="tag tag--out">{l.wordings} wordings</span>}
          {/\{(?!(company|role|title|position)\})[a-z_]+\}/i.test(l.text) && <span className="tag tag--warn">Has blanks to fill</span>}
        </span>
      </div>
    );
  };
  /** The box for a new line, or the button that opens it. */
  const adder = (where: string, label: string) => {
    if (adding === where)
      return (
        <EditLine
          key={`new:${where}`}
          id={`new:${where}`}
          text=""
          bullet={false}
          onSave={(t) => {
            setAdding(null);
            const text = t.replace(/\s+/g, " ").trim();
            if (!text) return;
            const cur = useCareer.getState().library;
            const [kind, gid] = where.split(":");
            const next =
              kind === "role" || kind === "project"
                ? addAchievement(cur, { kind, id: gid }, text).library
                : kind === "summary"
                  ? addSummary(cur, text, "")
                  : kind === "headline"
                    ? addHeadline(cur, text, "")
                    : addLetterParagraph(cur, text, "body");
            if (next === cur) return setToast({ text: "You already have one almost the same, so it wasn't added again.", undo: false });
            commit(next, "Added to your library. It's marked ready.");
          }}
          onCancel={() => setAdding(null)}
        />
      );
    return (
      <button className="btn btn--quiet lib-add" onClick={() => setAdding(where)}>
        {label}
      </button>
    );
  };
  const groupHead = (kind: "role" | "project", g: LineGroup) => {
    const id = `group:${kind}:${g.id}`;
    return (
      <div
        className="lib-group__head"
        data-item={id}
        role="button"
        tabIndex={0}
        aria-haspopup="menu"
        aria-expanded={menu === id}
        aria-label={`${g.title}, ${g.org}: options`}
        onClick={() => setMenu(id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setMenu(id);
          }
        }}
      >
        <strong>{g.title}</strong>
        <span>{[g.org, g.dates].filter(Boolean).join(", ")}</span>
      </div>
    );
  };
  const emptyNote = <p className="lib-empty">Nothing {filter === "all" ? "here yet" : `marked ${STATUS[filter as Status].label.toLowerCase()}`}.</p>;
  const group = (kind: "role" | "project") => (g: LineGroup) => {
    const lines = g.lines.map(line).filter(Boolean);
    return (
      <div className="lib-group" key={g.id}>
        {groupHead(kind, g)}
        {lines.length ? lines : adding === `${kind}:${g.id}` ? null : emptyNote}
        {adder(`${kind}:${g.id}`, "Add a line")}
      </div>
    );
  };
  const list = (ls: Line[]) => {
    const shown = ls.map(line).filter(Boolean);
    return shown.length ? shown : emptyNote;
  };

  const filters: { id: Filter; label: string; n: number }[] = [
    { id: "all", label: "All", n: all.length + v.skills.length },
    { id: "ready", label: "Ready", n: count("ready") },
    { id: "review", label: "Needs review", n: count("review") },
    { id: "planned", label: "Planned", n: count("planned") },
  ];
  const empty = isLibraryEmpty(library);
  const label = !menu
    ? ""
    : menu.startsWith("skill:")
      ? menu.slice(6)
      : menu.startsWith("group:")
        ? [...v.roles, ...v.projects].find((g) => g.id === menu.split(":")[2])?.title ?? ""
        : menu.startsWith("cred:")
          ? (v.credentials.find((c) => `cred:${c.id}` === menu)?.text ?? "")
          : (findLine(v, menu)?.line.text ?? "");

  return (
    <div className="container lib" ref={stageRef}>
      <div className="lib__head">
        <div>
          <h1>Your library</h1>
          <p className="lib__lead">Everything Elevé can put on a resume or letter. Only items marked Ready are used.</p>
        </div>
        <div className="lib__actions">
          <button className={`btn${empty ? " btn--primary" : ""}`} onClick={() => setImporting(true)}>
            Import JSON
          </button>
          <button className={`btn${empty ? "" : " btn--primary"}`} onClick={() => setForm({ kind: "role" })}>
            Add a role
          </button>
        </div>
      </div>

      {empty && (
        <p className="lib__lead">
          Start by importing a career library file, or type it in below. The <a href="/next/library-format/">format guide</a> shows how to write a file, with a{" "}
          <a href="/schema/career-library-1.0.json">JSON schema</a> to check it against.
        </p>
      )}

      {!empty && (
        <div className="lib__filters" role="radiogroup" aria-label="Show">
          {filters.map((f) => (
            <button key={f.id} role="radio" aria-checked={filter === f.id} className="chip" onClick={() => setFilter(f.id)}>
              {f.label} <span className="num">{f.n}</span>
            </button>
          ))}
        </div>
      )}

      <section className="lib-section">
        <h2>Your details</h2>
        {library.profile.name ? (
          <p className="lib-profile">
            <strong>{library.profile.name}</strong>
            {[library.profile.email, library.profile.phone, library.profile.location, ...library.profile.links].filter(Boolean).map((x) => (
              <span key={x}>{x}</span>
            ))}
          </p>
        ) : (
          <p className="lib-section__lead">Your name and how to reach you, for the top of every resume and letter.</p>
        )}
        <button className="btn btn--quiet lib-add" onClick={() => setForm({ kind: "profile" })}>
          {library.profile.name ? "Edit your details" : "Add your details"}
        </button>
      </section>

      <section className="lib-section">
        <h2>Experience</h2>
        {v.roles.length ? v.roles.map(group("role")) : <p className="lib-section__lead">Each job you&apos;ve held, with what you did there. Press a role for its options.</p>}
        <button className="btn btn--quiet lib-add" onClick={() => setForm({ kind: "role" })}>
          Add a role
        </button>
      </section>

      {v.unassigned.length > 0 && (
        <section className="lib-section lib-section--note">
          <h2>No employer yet</h2>
          <p className="lib-section__lead">These came without an employer, so Elevé won&apos;t put them under a role on its own. Choose a role for each, or leave them here.</p>
          {list(v.unassigned)}
        </section>
      )}

      <section className="lib-section">
        <h2>Projects</h2>
        {v.projects.length ? v.projects.map(group("project")) : <p className="lib-section__lead">Side projects, open source, things you built outside a job.</p>}
        <button className="btn btn--quiet lib-add" onClick={() => setForm({ kind: "project" })}>
          Add a project
        </button>
      </section>

      <section className="lib-section">
        <h2>Headlines</h2>
        {v.headlines.length ? list(v.headlines) : <p className="lib-section__lead">The line under your name, like Senior Backend Engineer.</p>}
        {adder("headline", "Add a headline")}
      </section>

      <section className="lib-section">
        <h2>Summaries</h2>
        {v.summaries.length ? list(v.summaries) : <p className="lib-section__lead">Two or three sentences about you. Write a few; Elevé picks the closest for each job.</p>}
        {adder("summary", "Add a summary")}
      </section>

      <section className="lib-section">
        <h2>Cover letter paragraphs</h2>
        {v.letter.length ? list(v.letter) : <p className="lib-section__lead">Openings, stories and closings in your own words. Write {"{company}"} or {"{role}"} where the job&apos;s should go.</p>}
        {adder("letter", "Add a paragraph")}
      </section>

      <section className="lib-section">
        <h2>Skills</h2>
        {v.skills.length > 0 && (
          <div className="lib-skills">
            {v.skills
              .filter((k) => show(k.status))
              .map((k) => (
                <button
                  key={k.name}
                  data-item={`skill:${k.name}`}
                  className={`chip chip--${k.status}`}
                  aria-haspopup="menu"
                  aria-expanded={menu === `skill:${k.name}`}
                  onClick={() => setMenu(`skill:${k.name}`)}
                >
                  {k.name}
                  {k.status !== "ready" && <span className="visually-hidden">, {STATUS[k.status].label}</span>}
                </button>
              ))}
          </div>
        )}
        <form
          className="lib-skills__add"
          onSubmit={(e) => {
            e.preventDefault();
            const names = skillText.split(",").map((x) => x.trim()).filter(Boolean);
            if (!names.length) return;
            setSkillText("");
            commit(addSkills(useCareer.getState().library, names), `${names.length === 1 ? names[0] : `${names.length} skills`} added.`);
          }}
        >
          <label htmlFor="ev-skill" className="visually-hidden">
            Add skills
          </label>
          <input id="ev-skill" value={skillText} placeholder="Add skills, separated by commas" onChange={(e) => setSkillText(e.target.value)} />
          <button className="btn" type="submit">
            Add
          </button>
        </form>
        {v.skills.length > 0 && <p className="lib-section__lead">Outlined skills aren&apos;t ready yet. Elevé never claims a skill that isn&apos;t.</p>}
      </section>

      <section className="lib-section">
        <h2>Education and certifications</h2>
        {v.credentials.length ? (
          v.credentials.map((c) => (
            <div
              key={c.id}
              data-item={`cred:${c.id}`}
              role="button"
              tabIndex={0}
              aria-haspopup="menu"
              aria-expanded={menu === `cred:${c.id}`}
              className={`lib-line${menu === `cred:${c.id}` ? " is-selected" : ""}`}
              onClick={() => setMenu(`cred:${c.id}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setMenu(`cred:${c.id}`);
                }
              }}
            >
              <span className="lib-line__text">{c.text}</span>
              <span className="lib-line__meta">
                <span className="tag tag--out">{c.kind === "education" ? "Education" : "Certification"}</span>
              </span>
            </div>
          ))
        ) : (
          <p className="lib-section__lead">Degrees, courses and certificates.</p>
        )}
        <button className="btn btn--quiet lib-add" onClick={() => setForm({ kind: "credential" })}>
          Add education or a certification
        </button>
      </section>

      {menu && !narrow && <ItemMenu id={menu} label={label} sections={sections} stage={stageRef.current} onAction={act} onClose={() => setMenu(null)} />}
      {menu && narrow && <ItemSheet quote={label} label="Options" sections={sections} onAction={act} onClose={() => setMenu(null)} />}
      {form && (
        <FormDialog
          {...formFor(library, form)}
          onClose={() => setForm(null)}
          onSubmit={(values) => {
            const f = form;
            setForm(null);
            const r = saveForm(useCareer.getState().library, f, values);
            commit(r.library, r.message);
          }}
        />
      )}
      {importing && (
        <ImportPanel
          read={(text) => {
            const r = readFile(text);
            parsed.current = r.library;
            return r.preview;
          }}
          guideHref="/next/library-format/"
          schemaHref="/schema/career-library-1.0.json"
          onClose={() => setImporting(false)}
          onImport={() => {
            setImporting(false);
            const incoming = parsed.current;
            parsed.current = null;
            if (!incoming) return;
            const cur = useCareer.getState().library;
            if (isLibraryEmpty(cur)) return commit(normalizeLibrary(incoming), "Library imported.");
            const { library: merged, report } = mergeLibraries(cur, incoming);
            commit(merged, `Merged into your library: ${report.achievementsAdded} new ${report.achievementsAdded === 1 ? "line" : "lines"}, ${report.duplicatesSkipped} already there. Nothing was overwritten.`);
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && history.length > 0 && (
            <button className="btn" onClick={undo}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
