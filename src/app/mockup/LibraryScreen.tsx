"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { libraryFromContentLibrary, contentImportNote, isContentLibrary } from "@/lib/engine/content-library";
import { EditLine } from "@/ui/EditLine";
import { ImportPanel, type ImportPreview } from "@/ui/ImportPanel";
import { ItemMenu, ItemSheet, type MenuSection } from "@/ui/menus";
import { LIBRARY, type LibGroup, type LibLine, type Library, type Status } from "./data";

/* The library screen, on sample data. Changes live only in this page. */

type Lib = Library;
type Filter = "all" | Status;

const STATUS: Record<Status, { label: string; cls: string }> = {
  ready: { label: "Ready", cls: "tag tag--good" },
  review: { label: "Needs review", cls: "tag tag--warn" },
  planned: { label: "Planned", cls: "tag tag--out" },
};

const mapGroups = (gs: LibGroup[], f: (l: LibLine[]) => LibLine[]) => gs.map((g) => ({ ...g, lines: f(g.lines) }));
/** Apply a change to every list of lines in the library. */
function mapLines(lib: Lib, f: (l: LibLine[]) => LibLine[]): Lib {
  return { ...lib, roles: mapGroups(lib.roles, f), projects: mapGroups(lib.projects, f), unassigned: f(lib.unassigned), summaries: f(lib.summaries), letter: f(lib.letter) };
}
function findLine(lib: Lib, id: string): { line: LibLine; where: "role" | "project" | "unassigned" | "summary" | "letter"; groupId?: string } | null {
  for (const g of lib.roles) for (const l of g.lines) if (l.id === id) return { line: l, where: "role", groupId: g.id };
  for (const g of lib.projects) for (const l of g.lines) if (l.id === id) return { line: l, where: "project", groupId: g.id };
  for (const l of lib.unassigned) if (l.id === id) return { line: l, where: "unassigned" };
  for (const l of lib.summaries) if (l.id === id) return { line: l, where: "summary" };
  for (const l of lib.letter) if (l.id === id) return { line: l, where: "letter" };
  return null;
}

/** Preview a real file with the engine's importer. Nothing is saved. */
function readFile(text: string): ImportPreview {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, format: "", counts: [], statuses: {}, notes: [], problem: "It isn't valid JSON." };
  }
  if (!isContentLibrary(data))
    return { ok: false, format: "", counts: [], statuses: {}, notes: [], problem: 'It isn\'t an Elevé career content library: "library_type" should be "eleve_career_content_library".' };
  const r = libraryFromContentLibrary(data);
  const lib = r.library;
  const lines = [...lib.roles.flatMap((x) => x.achievements), ...lib.projects.flatMap((x) => x.achievements), ...lib.loose];
  const version = (data as { schema_version?: unknown }).schema_version;
  return {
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
    notes: [...contentImportNote(r), "In the mockup nothing is saved: Import only shows what would happen."],
  };
}

export function LibraryScreen({ active, narrow }: { active: boolean; narrow: boolean }) {
  const [lib, setLib] = useState<Lib>(LIBRARY);
  const [history, setHistory] = useState<Lib[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [menu, setMenu] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const libRef = useRef(lib);
  libRef.current = lib;
  const historyRef = useRef(history);
  historyRef.current = history;

  const commit = (next: Lib, text: string) => {
    setHistory((h) => [...h.slice(-49), libRef.current]);
    setLib(next);
    setToast({ text, undo: true });
  };
  const undo = useCallback(() => {
    const h = historyRef.current;
    if (!h.length) return;
    setLib(h[h.length - 1]);
    setHistory(h.slice(0, -1));
    setToast({ text: "Change undone.", undo: false });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!active) return setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey && (e.target as HTMLElement)?.tagName !== "TEXTAREA") {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, undo]);

  const focusLine = (id: string) => window.requestAnimationFrame(() => stageRef.current?.querySelector<HTMLElement>(`[data-item="${id}"]`)?.focus());

  const sections = useMemo((): MenuSection[] => {
    if (!menu) return [];
    if (menu.startsWith("skill:")) {
      const name = menu.slice(6);
      const sk = lib.skills.find((s) => s.name === name);
      return [
        { label: "Mark as", entries: (Object.keys(STATUS) as Status[]).map((s) => ({ action: `status:${s}`, label: STATUS[s].label, disabled: sk?.status === s })) },
        { entries: [{ action: "remove", label: "Remove", danger: true }] },
      ];
    }
    const at = findLine(lib, menu);
    if (!at) return [];
    const out: MenuSection[] = [{ entries: [{ action: "edit", label: "Edit" }] }];
    out.push({ label: "Mark as", entries: (Object.keys(STATUS) as Status[]).map((s) => ({ action: `status:${s}`, label: STATUS[s].label, disabled: at.line.status === s })) });
    if (at.where === "role" || at.where === "unassigned") {
      const roles = lib.roles.filter((r) => r.id !== at.groupId);
      out.push({ label: at.where === "unassigned" ? "Choose a role" : "Move to", entries: roles.map((r) => ({ action: `to:${r.id}`, label: r.org })) });
    }
    out.push({ entries: [{ action: "remove", label: "Remove", danger: true }] });
    return out;
  }, [menu, lib]);

  const act = (action: string) => {
    const id = menu!;
    setMenu(null);
    const cur = libRef.current;
    if (id.startsWith("skill:")) {
      const name = id.slice(6);
      if (action === "remove") commit({ ...cur, skills: cur.skills.filter((s) => s.name !== name) }, `${name} removed.`);
      else if (action.startsWith("status:")) {
        const st = action.slice(7) as Status;
        commit({ ...cur, skills: cur.skills.map((s) => (s.name === name ? { ...s, status: st } : s)) }, `${name} marked ${STATUS[st].label.toLowerCase()}.`);
      }
      return;
    }
    if (action === "edit") return setEditing(id);
    if (action === "remove")
      return commit(
        mapLines(cur, (ls) => ls.filter((l) => l.id !== id)),
        "Line removed.",
      );
    if (action.startsWith("status:")) {
      const st = action.slice(7) as Status;
      commit(
        mapLines(cur, (ls) => ls.map((l) => (l.id === id ? { ...l, status: st } : l))),
        st === "ready" ? "Marked ready. It can go on resumes now." : `Marked ${STATUS[st].label.toLowerCase()}. It stays out of resumes until it's ready.`,
      );
      return focusLine(id);
    }
    if (action.startsWith("to:")) {
      const to = action.slice(3);
      const line = findLine(cur, id)!.line;
      const without = mapLines(cur, (ls) => ls.filter((l) => l.id !== id));
      const next = { ...without, roles: without.roles.map((r) => (r.id === to ? { ...r, lines: [...r.lines, line] } : r)) };
      commit(next, `Moved to ${cur.roles.find((r) => r.id === to)!.org}.`);
      return focusLine(id);
    }
  };

  const show = (s: Status) => filter === "all" || filter === s;
  const all = [...lib.roles.flatMap((g) => g.lines), ...lib.projects.flatMap((g) => g.lines), ...lib.unassigned, ...lib.summaries, ...lib.letter];
  const count = (s: Status) => all.filter((l) => l.status === s).length + lib.skills.filter((k) => k.status === s).length;

  const line = (l: LibLine) => {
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
            if (clean && clean !== l.text)
              commit(
                mapLines(libRef.current, (ls) => ls.map((x) => (x.id === l.id ? { ...x, text: clean } : x))),
                "Line edited.",
              );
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
  const group = (g: LibGroup) => {
    const lines = g.lines.map(line).filter(Boolean);
    return (
      <div className="lib-group" key={g.id}>
        <div className="lib-group__head">
          <strong>{g.title}</strong>
          <span>
            {g.org}, {g.dates}
          </span>
        </div>
        {lines.length ? lines : <p className="lib-empty">Nothing {filter === "all" ? "here yet" : `marked ${STATUS[filter as Status].label.toLowerCase()}`}.</p>}
      </div>
    );
  };

  const filters: { id: Filter; label: string; n: number }[] = [
    { id: "all", label: "All", n: all.length + lib.skills.length },
    { id: "ready", label: "Ready", n: count("ready") },
    { id: "review", label: "Needs review", n: count("review") },
    { id: "planned", label: "Planned", n: count("planned") },
  ];
  const unassigned = lib.unassigned.map(line).filter(Boolean);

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
          <button className="btn" onClick={() => setToast({ text: "Adding a role comes in Milestone 4. This is a mockup.", undo: false })}>
            Add a role
          </button>
        </div>
      </div>

      <div className="lib__filters" role="radiogroup" aria-label="Show">
        {filters.map((f) => (
          <button key={f.id} role="radio" aria-checked={filter === f.id} className="chip" onClick={() => setFilter(f.id)}>
            {f.label} <span className="num">{f.n}</span>
          </button>
        ))}
      </div>

      <section className="lib-section">
        <h2>Experience</h2>
        {lib.roles.map(group)}
      </section>

      {lib.unassigned.length > 0 && (
        <section className="lib-section lib-section--note">
          <h2>No employer yet</h2>
          <p className="lib-section__lead">These came without an employer, so Elevé won&apos;t put them under a role on its own. Choose a role for each, or leave them for the Projects section.</p>
          {unassigned.length ? unassigned : <p className="lib-empty">Nothing marked {STATUS[filter as Status]?.label.toLowerCase()}.</p>}
        </section>
      )}

      <section className="lib-section">
        <h2>Projects</h2>
        {lib.projects.map(group)}
      </section>

      <section className="lib-section">
        <h2>Summaries</h2>
        {lib.summaries.map(line)}
      </section>

      <section className="lib-section">
        <h2>Cover letter paragraphs</h2>
        {lib.letter.map(line)}
      </section>

      <section className="lib-section">
        <h2>Skills</h2>
        <div className="lib-skills">
          {lib.skills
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

      {menu && !narrow && (
        <ItemMenu
          id={menu}
          label={menu.startsWith("skill:") ? menu.slice(6) : (findLine(lib, menu)?.line.text ?? "")}
          sections={sections}
          stage={stageRef.current}
          onAction={act}
          onClose={() => setMenu(null)}
        />
      )}
      {menu && narrow && (
        <ItemSheet quote={menu.startsWith("skill:") ? menu.slice(6) : (findLine(lib, menu)?.line.text ?? "")} label="Options" sections={sections} onAction={act} onClose={() => setMenu(null)} />
      )}
      {importing && (
        <ImportPanel
          read={async (f) => readFile(await f.text())}
          onClose={() => setImporting(false)}
          onImport={() => {
            setImporting(false);
            setToast({ text: "Importing for real comes in Milestone 4. Nothing was saved.", undo: false });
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
