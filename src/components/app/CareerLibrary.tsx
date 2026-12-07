"use client";

import { useRef, useState } from "react";
import { eraseEverything, useApplications, useCareer, useReady } from "@/lib/store";
import { librarySize, mergeLibraries, newCredential, newProject, roleLabel, type Achievement, type Role } from "@/lib/engine/career";
import { addAchievement, addSkills, removeAchievement, removeSkill, updateAchievement } from "@/lib/engine/library-ops";
import { backupProblem, readBackup, restoreMessage } from "@/lib/engine/backup";
import { saveBlob } from "@/lib/export";
import { ImportResume } from "./ImportResume";
import { RoleForm } from "./RoleForm";
import { Chip } from "./bits";
import { AutoTextarea, Field, toast } from "@/components/ui";

/**
 * The career library: canonical facts reused by every application.
 * Edits here never change applications already in progress or exported.
 */
export function CareerLibraryPage() {
  const ready = useReady();
  const lib = useCareer((s) => s.library);
  const setLibrary = useCareer((s) => s.setLibrary);
  const apps = useApplications((s) => s.apps);
  const importApps = useApplications((s) => s.importMany);
  const [importOpen, setImportOpen] = useState(false);
  const [roleForm, setRoleForm] = useState<{ role?: Role } | null>(null);
  const [skill, setSkill] = useState("");
  const restoreRef = useRef<HTMLInputElement>(null);
  if (!ready) return <p className="py-20 text-center text-sm text-muted">Loading…</p>;

  const size = librarySize(lib);
  const p = lib.profile;
  const setProfile = (k: keyof typeof p, v: string) => setLibrary((l) => ({ ...l, profile: { ...l.profile, [k]: v } }));

  const backup = () => {
    const blob = new Blob([JSON.stringify({ app: "eleve", version: 2, exportedAt: new Date().toISOString(), library: lib, applications: apps }, null, 2)], { type: "application/json" });
    saveBlob(blob, `eleve-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };
  const restore = async (file: File) => {
    try {
      const data: unknown = JSON.parse(await file.text());
      const problem = backupProblem(data);
      if (problem) return toast(problem);
      const contents = readBackup(data);
      if (!contents) throw new Error("Not an Elevé backup");
      if (!window.confirm("Add the career library and applications in this backup to the ones on this device? Nothing here is removed.")) return;
      setLibrary((l) => mergeLibraries(l, contents.library).library);
      const { added, updated } = importApps(contents.applications);
      toast(restoreMessage(contents, added, updated));
    } catch {
      toast("That file isn't an Elevé backup.");
    }
  };

  const startFresh = () => {
    const what = `your career library${apps.length ? ` and ${plural(apps.length, "application")}` : ""}`;
    if (!window.confirm(`Erase everything and start fresh?\n\nThis deletes ${what} from this browser. It can't be undone. Download a backup first if you might want any of it back.`)) return;
    void eraseEverything().then((ok) => {
      window.scrollTo({ top: 0 });
      toast(ok ? "Everything was erased. You're starting fresh." : "Some saved data couldn't be erased. Close other Elevé tabs and try again, or clear this site's data in your browser settings.");
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-10 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4 pt-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Career library</h1>
          <p className="mt-2 text-muted">
            Your work history, kept in one place and reused for every application.
            {size.roles + size.achievements + size.skills > 0 &&
              ` ${plural(size.roles, "role")} · ${plural(size.achievements, "achievement")} · ${plural(size.skills, "skill")}`}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-primary" onClick={() => setImportOpen(true)}>
            Import a resume
          </button>
        </div>
      </header>

      <Section title="Contact details" hint="Shown at the top of every resume.">
        <p className="mb-3 flex gap-2 rounded-lg border border-good/30 bg-good/5 px-3 py-2 text-sm">
          <span aria-hidden="true">🔒</span>
          <span>
            <strong className="font-semibold">Stored only in this browser.</strong> Your contact details are never sent to us or anyone
            else. Elevé has no server and no account. They only leave this device when you export or share a resume yourself.
          </span>
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" value={p.name} onChange={(v) => setProfile("name", v)} />
          <Field label="Email" value={p.email} onChange={(v) => setProfile("email", v)} type="email" />
          <Field label="Phone" value={p.phone} onChange={(v) => setProfile("phone", v)} />
          <Field label="Location" value={p.location} onChange={(v) => setProfile("location", v)} placeholder="City, Country or Remote" />
          <label className="block sm:col-span-2">
            <span className="label">Links (one per line)</span>
            <textarea
              className="input min-h-16"
              value={p.links.join("\n")}
              onChange={(e) => setLibrary((l) => ({ ...l, profile: { ...l.profile, links: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean) } }))}
              placeholder="linkedin.com/in/you"
            />
          </label>
        </div>
      </Section>

      <Section
        title="Experience"
        hint="Achievements are the building blocks of every resume. Write them once; Elevé picks the right ones for each job."
        action={
          <button className="btn" onClick={() => setRoleForm({})}>
            + Add a role
          </button>
        }
      >
        {lib.roles.length === 0 && <p className="text-sm text-muted">No roles yet. Import a resume or add one.</p>}
        <div className="space-y-4">
          {lib.roles.map((r) => (
            <div key={r.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{roleLabel(r)}</p>
                  <p className="text-xs text-muted">{[[r.start, r.end].filter(Boolean).join(" – "), r.location].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex gap-1">
                  <button className="btn btn-ghost text-sm" onClick={() => setRoleForm({ role: r })}>
                    Edit
                  </button>
                  <button
                    className="btn btn-ghost text-sm text-bad"
                    onClick={() => window.confirm(`Delete ${roleLabel(r)} and its achievements from your library? Applications you already made keep their copy.`) && setLibrary((l) => ({ ...l, roles: l.roles.filter((x) => x.id !== r.id) }))}
                  >
                    Delete
                  </button>
                </div>
              </div>
              <AchievementList items={r.achievements} onAdd={(t) => setLibrary((l) => addAchievement(l, { kind: "role", id: r.id }, t, "manual").library)} />
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Projects"
        hint="Personal, open-source, freelance or portfolio work."
        action={
          <button className="btn" onClick={() => setLibrary((l) => ({ ...l, projects: [...l.projects, newProject({ name: "New project" })] }))}>
            + Add a project
          </button>
        }
      >
        {lib.projects.length === 0 && <p className="text-sm text-muted">No projects yet.</p>}
        <div className="space-y-4">
          {lib.projects.map((pr, i) => (
            <div key={pr.id} className="card space-y-3 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name" value={pr.name} onChange={(v) => setLibrary((l) => ({ ...l, projects: l.projects.map((x, j) => (j === i ? { ...x, name: v } : x)) }))} />
                <Field label="Link" value={pr.link} onChange={(v) => setLibrary((l) => ({ ...l, projects: l.projects.map((x, j) => (j === i ? { ...x, link: v } : x)) }))} />
                <Field
                  label="One-line description"
                  className="sm:col-span-2"
                  value={pr.description}
                  onChange={(v) => setLibrary((l) => ({ ...l, projects: l.projects.map((x, j) => (j === i ? { ...x, description: v } : x)) }))}
                />
              </div>
              <AchievementList items={pr.achievements} onAdd={(t) => setLibrary((l) => addAchievement(l, { kind: "project", id: pr.id }, t, "manual").library)} />
              <button className="text-xs text-bad hover:underline" onClick={() => window.confirm(`Delete ${pr.name}?`) && setLibrary((l) => ({ ...l, projects: l.projects.filter((x) => x.id !== pr.id) }))}>
                Delete project
              </button>
            </div>
          ))}
        </div>
      </Section>

      {lib.loose.length > 0 && (
        <Section title="Other achievements" hint="Examples not linked to a role yet, such as volunteering or study.">
          <div className="card p-4">
            <AchievementList items={lib.loose} onAdd={(t) => setLibrary((l) => addAchievement(l, { kind: "loose" }, t, "manual").library)} />
          </div>
        </Section>
      )}

      <Section title="Skills" hint="Tools, technologies and strengths. Elevé puts the ones each job asks for first.">
        <div className="flex flex-wrap gap-1.5">
          {lib.skills.map((s) => (
            <Chip key={s} onRemove={() => setLibrary((l) => removeSkill(l, s))} removeLabel={`Remove ${s}`}>
              {s}
            </Chip>
          ))}
        </div>
        <form
          className="mt-3 flex max-w-md gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setLibrary((l) => addSkills(l, skill.split(",")));
            setSkill("");
          }}
        >
          <input className="input" value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="Add skills, separated by commas" aria-label="Add skills" />
          <button className="btn" disabled={!skill.trim()}>
            Add
          </button>
        </form>
      </Section>

      <Section title="Education and certifications">
        <ul className="space-y-2">
          {lib.credentials.map((c, i) => (
            <li key={c.id} className="card grid gap-2 p-3 sm:grid-cols-[1fr_1fr_90px_auto] sm:items-end">
              <Field label={c.kind === "education" ? "Degree" : "Certification"} value={c.title} onChange={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, title: v } : x)) }))} />
              <Field label={c.kind === "education" ? "School" : "Issuer"} value={c.org} onChange={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, org: v } : x)) }))} />
              <Field label="Year" value={c.year} onChange={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, year: v } : x)) }))} />
              <button className="btn btn-ghost text-bad" aria-label={`Delete ${c.title}`} onClick={() => setLibrary((l) => ({ ...l, credentials: l.credentials.filter((x) => x.id !== c.id) }))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <button className="btn" onClick={() => setLibrary((l) => ({ ...l, credentials: [...l.credentials, newCredential("education", "")] }))}>
            + Education
          </button>
          <button className="btn" onClick={() => setLibrary((l) => ({ ...l, credentials: [...l.credentials, newCredential("certification", "")] }))}>
            + Certification
          </button>
        </div>
      </Section>

      {(lib.summaries.length > 0 || lib.headlines.length > 0) && (
        <Section title="Summaries and headlines" hint="Versions you've written for past applications. Elevé suggests the closest one for each new job.">
          <ul className="space-y-2">
            {lib.summaries.map((s) => (
              <li key={s.id} className="card p-3 text-sm">
                {s.label && <p className="text-xs text-muted">{s.label}</p>}
                <p className="mt-1">{s.text}</p>
                <button className="mt-1 text-xs text-bad hover:underline" onClick={() => setLibrary((l) => ({ ...l, summaries: l.summaries.filter((x) => x.id !== s.id) }))}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
          {lib.headlines.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {lib.headlines.map((h) => (
                <Chip key={h.id} onRemove={() => setLibrary((l) => ({ ...l, headlines: l.headlines.filter((x) => x.id !== h.id) }))}>
                  {h.text}
                </Chip>
              ))}
            </div>
          )}
        </Section>
      )}

      <Section title="Backup" hint="Everything lives on this device. Save a backup file to move it to another browser or keep it safe.">
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={backup}>
            Download backup
          </button>
          <button className="btn" onClick={() => restoreRef.current?.click()}>
            Restore from backup
          </button>
          <input ref={restoreRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Backup file" onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
        </div>
      </Section>

      <Section title="Start fresh" hint="Erase your career library and every application from this browser, as if you had never used Elevé.">
        <button className="btn text-bad" onClick={startFresh}>
          Erase everything…
        </button>
      </Section>

      <ImportResume open={importOpen} onClose={() => setImportOpen(false)} />
      {roleForm && <RoleForm open onClose={() => setRoleForm(null)} role={roleForm.role} />}
    </div>
  );
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          {hint && <p className="text-sm text-muted">{hint}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function AchievementList({ items, onAdd }: { items: Achievement[]; onAdd: (text: string) => void }) {
  const setLibrary = useCareer((s) => s.setLibrary);
  const [text, setText] = useState("");
  return (
    <div className="mt-3">
      <ul className="space-y-2">
        {items.map((a) => (
          <li key={a.id} className="group flex gap-2">
            <span className="pt-2 text-muted" aria-hidden>
              •
            </span>
            <div className="min-w-0 flex-1">
              <AutoTextarea value={a.text} onChange={(v) => setLibrary((l) => updateAchievement(l, a.id, v))} aria-label="Achievement" />
              <p className="mt-0.5 text-xs text-muted">
                {[a.skills.slice(0, 4).join(", "), a.usedIn.length ? `used in ${a.usedIn.length} application${a.usedIn.length > 1 ? "s" : ""}` : "", a.variants.length ? `${a.variants.length} tailored wording${a.variants.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ")}
              </p>
            </div>
            <button className="btn-icon opacity-60 group-hover:opacity-100" aria-label="Delete achievement" onClick={() => setLibrary((l) => removeAchievement(l, a.id))}>
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onAdd(text);
          setText("");
        }}
      >
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add an achievement" aria-label="New achievement" />
        <button className="btn" disabled={!text.trim()}>
          Add
        </button>
      </form>
    </div>
  );
}
