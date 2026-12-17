"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isLibraryEmpty, mergeLibraries, normalizeLibrary, statusOf, type CareerLibrary } from "@/lib/engine/career";
import { contentImportNote, isContentLibrary, libraryFromContentLibrary } from "@/lib/engine/content-library";
import { moveAchievement, removeAchievement, removeLetterParagraph, removeSkill, removeVariant, setTagStatus, updateAchievement, updateLetterParagraph, updateVariant, type Tagged } from "@/lib/engine/library-ops";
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
    letter: (lib.letterParagraphs ?? []).map(line("letter")),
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
    const at = findLine(v, menu);
    if (!at) return [];
    const out: MenuSection[] = [{ entries: [{ action: "edit", label: "Edit" }] }];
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
    const at = findLine(view(cur), id);
    if (!at) return;
    if (action === "edit") return setEditing(id);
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
          {l.wordings > 1 && <span className="tag tag--out">{l.wordings} wordings</span>}
          {/\{[a-z_]+\}/i.test(l.text) && <span className="tag tag--warn">Has blanks to fill</span>}
        </span>
      </div>
    );
  };
  const emptyNote = <p className="lib-empty">Nothing {filter === "all" ? "here yet" : `marked ${STATUS[filter as Status].label.toLowerCase()}`}.</p>;
  const group = (g: LineGroup) => {
    const lines = g.lines.map(line).filter(Boolean);
    return (
      <div className="lib-group" key={g.id}>
        <div className="lib-group__head">
          <strong>{g.title}</strong>
          <span>{[g.org, g.dates].filter(Boolean).join(", ")}</span>
        </div>
        {lines.length ? lines : emptyNote}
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
  const label = menu ? (menu.startsWith("skill:") ? menu.slice(6) : (findLine(v, menu)?.line.text ?? "")) : "";

  return (
    <div className="container lib" ref={stageRef}>
      <div className="lib__head">
        <div>
          <h1>Your library</h1>
          <p className="lib__lead">Everything Elevé can put on a resume or letter. Only items marked Ready are used.</p>
        </div>
        <div className="lib__actions">
          <button className="btn btn--primary" onClick={() => setImporting(true)}>
            Import JSON
          </button>
        </div>
      </div>

      {empty ? (
        <section className="lib-section">
          <h2>Nothing here yet</h2>
          <p className="lib-section__lead">
            Import a career library file to start. The <a href="/next/library-format/">format guide</a> shows how to write one, with a{" "}
            <a href="/schema/career-library-1.0.json">JSON schema</a> to check it against.
          </p>
        </section>
      ) : (
        <>
          <div className="lib__filters" role="radiogroup" aria-label="Show">
            {filters.map((f) => (
              <button key={f.id} role="radio" aria-checked={filter === f.id} className="chip" onClick={() => setFilter(f.id)}>
                {f.label} <span className="num">{f.n}</span>
              </button>
            ))}
          </div>

          {v.roles.length > 0 && (
            <section className="lib-section">
              <h2>Experience</h2>
              {v.roles.map(group)}
            </section>
          )}

          {v.unassigned.length > 0 && (
            <section className="lib-section lib-section--note">
              <h2>No employer yet</h2>
              <p className="lib-section__lead">These came without an employer, so Elevé won&apos;t put them under a role on its own. Choose a role for each, or leave them here.</p>
              {list(v.unassigned)}
            </section>
          )}

          {v.projects.length > 0 && (
            <section className="lib-section">
              <h2>Projects</h2>
              {v.projects.map(group)}
            </section>
          )}

          {v.headlines.length > 0 && (
            <section className="lib-section">
              <h2>Headlines</h2>
              {list(v.headlines)}
            </section>
          )}

          {v.summaries.length > 0 && (
            <section className="lib-section">
              <h2>Summaries</h2>
              {list(v.summaries)}
            </section>
          )}

          {v.letter.length > 0 && (
            <section className="lib-section">
              <h2>Cover letter paragraphs</h2>
              {list(v.letter)}
            </section>
          )}

          {v.skills.length > 0 && (
            <section className="lib-section">
              <h2>Skills</h2>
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
              <p className="lib-section__lead">Outlined skills aren&apos;t ready yet. Elevé never claims a skill that isn&apos;t.</p>
            </section>
          )}
        </>
      )}

      {menu && !narrow && <ItemMenu id={menu} label={label} sections={sections} stage={stageRef.current} onAction={act} onClose={() => setMenu(null)} />}
      {menu && narrow && <ItemSheet quote={label} label="Options" sections={sections} onAction={act} onClose={() => setMenu(null)} />}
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
