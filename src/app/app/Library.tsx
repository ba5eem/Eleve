"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Application } from "@/lib/engine/application";
import type { CareerLibrary } from "@/lib/engine/career";
import { saveBlob } from "@/lib/export";
import { FormDialog } from "@/ui/FormDialog";
import { EditLine } from "@/ui/EditLine";
import { ImportPanel, type ImportKind } from "@/ui/ImportPanel";
import { extractText, readProblem } from "@/lib/extract-text";
import { ItemMenu, ItemSheet, MenuButton, type MenuSection } from "@/ui/menus";
import { useApplications, useCareer, useOpen } from "@/app-state/store";
import { ERASED, ERASE_FAILED, eraseEverything, useErased } from "@/app-state/erase";
import {
  addLibraryLine,
  addLibrarySkills,
  backupFile,
  editLibraryLine,
  emptyNote as emptyText,
  ERASE_CONFIRM,
  importLibrary,
  libraryAction,
  libraryFilters,
  libraryForm,
  libraryMenu,
  libraryView,
  markReviewed,
  menuLabel,
  PART_LABEL,
  readLibraryFile,
  readResumeText,
  restoreFile,
  saveLibraryForm,
  STATUS_LABEL,
  undoRestoredApps,
  type Filter,
  type Form,
  type Line,
  type LineGroup,
  type Outcome,
  type Status,
} from "@/app-state/library";

/* The library on real data: what Elevé can put on a resume or letter. Its rules are in app-state/library.ts, shared with the iPhone. */

const STATUS_CLS: Record<Status, string> = { ready: "tag tag--good", review: "tag tag--warn", planned: "tag tag--out" };

/** Import: a resume (PDF or Word), or a career library file (JSON). */
const IMPORT_MENU: MenuSection[] = [
  {
    entries: [
      { action: "resume", label: "A resume or cover letter (PDF or Word)" },
      { action: "json", label: "A career library file (JSON)" },
    ],
  },
];

/** What Undo goes back to: the library before a change and, after a restore, the opportunities it replaced and added. */
interface Past {
  library: CareerLibrary;
  apps?: { before: Application[]; restored: Application[] };
}

export function LibraryScreen({ active, narrow }: { active: boolean; narrow: boolean }) {
  const library = useCareer((s) => s.library);
  const replaceLibrary = useCareer((s) => s.replaceLibrary);
  const v = useMemo(() => libraryView(library), [library]);
  const [history, setHistory] = useState<Past[]>([]);
  // Erase everything (here or in Settings) leaves nothing to undo back to.
  const erased = useErased((s) => s.count);
  useEffect(() => setHistory([]), [erased]);
  const [filter, setFilter] = useState<Filter>("all");
  const [menu, setMenu] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [importing, setImporting] = useState<ImportKind | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [erasing, setErasing] = useState(false);
  const restoreRef = useRef<HTMLInputElement>(null);
  /** Where a new line is being typed: "role:<id>", "project:<id>", "summary", "headline" or "letter". */
  const [adding, setAdding] = useState<string | null>(null);
  const [skillText, setSkillText] = useState("");
  const [toast, setToast] = useState<{ text: string; undo: boolean; stay?: boolean } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef(history);
  historyRef.current = history;
  const parsed = useRef<CareerLibrary | null>(null);

  const commit = (next: CareerLibrary, text: string, apps?: Past["apps"]) => {
    const cur = useCareer.getState().library;
    if (next === cur) return;
    setHistory((h) => [...h.slice(-49), { library: cur, apps }]);
    replaceLibrary(next);
    setToast({ text, undo: true });
  };
  const undo = useCallback(() => {
    const h = historyRef.current;
    if (!h.length) return;
    const { library: was, apps } = h[h.length - 1];
    replaceLibrary(was);
    if (apps) {
      useApplications.setState((s) => ({ apps: undoRestoredApps(s.apps, apps.before, apps.restored) }));
      if (!useApplications.getState().apps.some((a) => a.id === useOpen.getState().id)) useOpen.getState().open(null);
    }
    setHistory(h.slice(0, -1));
    setToast({ text: "Change undone.", undo: false });
  }, [replaceLibrary]);

  useEffect(() => {
    if (!toast || toast.stay) return;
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

  const sections = useMemo(() => (menu ? libraryMenu(v, menu) : []), [menu, v]);

  /** Save a change, open what it asks for, or say why nothing changed. */
  const apply = (o: Outcome) => {
    if (o.kind === "commit") {
      commit(o.library, o.message);
      if (o.focus) focusLine(o.focus);
    } else if (o.kind === "note") setToast({ text: o.message, undo: false });
    else if (o.kind === "edit") setEditing(o.id);
    else if (o.kind === "add") setAdding(o.where);
    else if (o.kind === "form") setForm(o.form);
  };
  const act = (action: string) => {
    const id = menu!;
    setMenu(null);
    apply(libraryAction(useCareer.getState().library, id, action));
  };

  const backup = () => {
    const f = backupFile(useCareer.getState().library, useApplications.getState().apps);
    saveBlob(new Blob([f.text], { type: "application/json" }), f.name);
    setToast({ text: `Backup saved as ${f.name}.`, undo: false });
  };
  const restore = async (file: File) => {
    const before = useApplications.getState().apps;
    const r = restoreFile(useCareer.getState().library, before, await file.text());
    if (!r.ok) return setToast({ text: r.message, undo: false });
    useApplications.getState().importMany(r.changed);
    commit(r.library, r.message, { before, restored: r.changed });
  };
  const erase = () => {
    setErasing(false);
    void eraseEverything().then((ok) => setToast({ text: ok ? ERASED : ERASE_FAILED, undo: false, stay: !ok }), () => setToast({ text: ERASE_FAILED, undo: false, stay: true }));
  };

  const show = (s: Status) => filter === "all" || filter === s;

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
            apply(editLibraryLine(useCareer.getState().library, l.id, t));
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
          <span className={STATUS_CLS[l.status]}>{STATUS_LABEL[l.status]}</span>
          {l.part && <span className="tag tag--out">{PART_LABEL[l.part]}</span>}
          {l.wordings > 1 && <span className="tag tag--out">{l.wordings} wordings</span>}
          {l.blanks && <span className="tag tag--warn">Has blanks to fill</span>}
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
            apply(addLibraryLine(useCareer.getState().library, where, t));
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
  const emptyNote = <p className="lib-empty">{emptyText(filter)}</p>;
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

  const filters = libraryFilters(v);
  const empty = v.empty;
  const label = menu ? menuLabel(v, menu) : "";

  return (
    <div className="container lib" ref={stageRef}>
      <div className="lib__head">
        <div>
          <h1>Your library</h1>
          <p className="lib__lead">Everything Elevé can put on a resume or letter. Only items marked Ready are used.</p>
        </div>
        <div className="lib__actions">
          <MenuButton
            label="Import"
            className={`btn${empty ? " btn--primary" : ""}`}
            sections={IMPORT_MENU}
            onAction={(a) => setImporting(a === "resume" ? "resume" : "json")}
          />
          <button className={`btn${empty ? "" : " btn--primary"}`} onClick={() => setForm({ kind: "role" })}>
            Add a role
          </button>
        </div>
      </div>

      {empty && (
        <p className="lib__lead">
          Start by importing your resume (PDF or Word) or a career library file, or type it in below. The <a href="/app/library-format/">format guide</a> shows how to write a file, with a{" "}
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
      {filter === "review" && filters.some((f) => f.id === "review" && f.n > 0) && (
        <p className="lib__reviewed">
          <span>Check these before Elevé uses them: press one to edit it, or to mark it ready on its own.</span>
          <button className="btn" onClick={() => apply(markReviewed(useCareer.getState().library))}>
            Mark all ready
          </button>
        </p>
      )}

      <section className="lib-section">
        <h2>Your details</h2>
        {v.profile.name ? (
          <p className="lib-profile">
            <strong>{v.profile.name}</strong>
            {v.profile.details.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </p>
        ) : (
          <p className="lib-section__lead">Your name and how to reach you, for the top of every resume and letter.</p>
        )}
        <button className="btn btn--quiet lib-add" onClick={() => setForm({ kind: "profile" })}>
          {v.profile.name ? "Edit your details" : "Add your details"}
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
                  {k.status !== "ready" && <span className="visually-hidden">, {STATUS_LABEL[k.status]}</span>}
                </button>
              ))}
          </div>
        )}
        <form
          className="lib-skills__add"
          onSubmit={(e) => {
            e.preventDefault();
            const o = addLibrarySkills(useCareer.getState().library, skillText);
            if (o.kind === "none") return;
            setSkillText("");
            apply(o);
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

      <section className="lib-section">
        <h2>Your data</h2>
        <p className="lib-section__lead">Everything stays on this device. Save a backup to keep a copy or to move your library and opportunities to another device, such as the iPhone app.</p>
        <div className="lib__data">
          <button className="btn" onClick={backup}>
            Save a backup
          </button>
          <button className="btn" onClick={() => restoreRef.current?.click()}>
            Restore from a backup
          </button>
          <button className="btn btn--quiet lib__erase" onClick={() => setErasing(true)}>
            Erase everything
          </button>
        </div>
        <input
          ref={restoreRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void restore(f);
          }}
        />
      </section>

      {menu && !narrow && <ItemMenu id={menu} label={label} sections={sections} stage={stageRef.current} onAction={act} onClose={() => setMenu(null)} />}
      {menu && narrow && <ItemSheet quote={label} label="Options" sections={sections} onAction={act} onClose={() => setMenu(null)} />}
      {form && (
        <FormDialog
          {...libraryForm(library, form)}
          onClose={() => setForm(null)}
          onSubmit={(values) => {
            const f = form;
            setForm(null);
            apply(saveLibraryForm(useCareer.getState().library, f, values));
          }}
        />
      )}
      {erasing && <FormDialog title="Erase everything?" lead={ERASE_CONFIRM} fields={[]} submit="Erase everything" onClose={() => setErasing(false)} onSubmit={erase} />}
      {importing && (
        <ImportPanel
          kind={importing}
          read={async (file) => {
            const r = importing === "resume" ? readResumeText(await extractText(file).catch((e) => Promise.reject(new Error(readProblem(e))))) : readLibraryFile(await file.text());
            parsed.current = r.library;
            return r.preview;
          }}
          guideHref="/app/library-format/"
          schemaHref="/schema/career-library-1.0.json"
          onClose={() => setImporting(null)}
          onImport={() => {
            setImporting(null);
            const incoming = parsed.current;
            parsed.current = null;
            if (!incoming) return;
            apply(importLibrary(useCareer.getState().library, incoming));
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.stay && (
            <button className="btn" onClick={() => (setToast(null), setErasing(true))}>
              Try again
            </button>
          )}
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
