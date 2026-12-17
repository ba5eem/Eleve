"use client";

import { useRef, useState } from "react";
import { eraseEverything, useApplications, useCareer, useReady } from "@/lib/store";
import { isHeld, isStatusTag, LETTER_PARTS, librarySize, STATUS_CHOICES, statusOf, mergeLibraries, newCredential, newProject, roleLabel, type Achievement, type LetterPart, type Role } from "@/lib/engine/career";
import {
  addAchievement, addHeadline, addLetterParagraph, addSkills, addSummary, addWording, removeAchievement, removeLetterParagraph, removeSkill,
  removeTag, removeVariant, removeWording, setTagStatus, setWordingText, updateAchievement, updateLetterParagraph, updateVariant, updateWording, type Tagged,
} from "@/lib/engine/library-ops";
import { LINES_FOR_CHOICE } from "@/lib/engine/setup";
import { takeSnapshot } from "@/lib/snapshots";
import { backupProblem, readBackup, restoreMessage } from "@/lib/engine/backup";
import { isContentLibrary } from "@/lib/engine/content-library";
import { downloadBackup, useLastBackup } from "@/lib/backup-file";
import { ImportResume } from "./ImportResume";
import { SnapshotList, StorageProtection } from "./DataSafety";
import { RoleForm } from "./RoleForm";
import { Chip, timeAgo } from "./bits";
import { AutoTextarea, Field, toast } from "@/components/ui";

/** The first placeholder a letter can't fill, e.g. "{hiring_manager}". */
const unfillable = (text: string) => text.match(/\{(?!(?:company|role|title|position)\})\w+\}/i)?.[0];

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

const PART: Record<LetterPart, { title: string; one: string; hint: string }> = {
  opening: { title: "Openings", one: "Opening", hint: "Why this job, in your words. The best match for the posting goes first." },
  body: { title: "Body paragraphs", one: "Body", hint: "A story or strength. Picked by the skills it mentions; up to two per letter." },
  closing: { title: "Closings", one: "Closing", hint: "How you'd like to sign off before your name." },
};

/**
 * The career library: canonical facts reused by every application.
 * Edits here never change applications already sent.
 */
export function CareerLibraryPage() {
  const ready = useReady();
  const lib = useCareer((s) => s.library);
  const setLibrary = useCareer((s) => s.setLibrary);
  const apps = useApplications((s) => s.apps);
  const importApps = useApplications((s) => s.importMany);
  const lastBackup = useLastBackup();
  const [importOpen, setImportOpen] = useState(false);
  const [roleForm, setRoleForm] = useState<{ role?: Role } | null>(null);
  const [skill, setSkill] = useState("");
  const restoreRef = useRef<HTMLInputElement>(null);
  if (!ready) return <p className="py-20 text-center text-sm text-muted">Loading…</p>;

  const size = librarySize(lib);
  const p = lib.profile;
  const letters = lib.letterParagraphs ?? [];
  const setProfile = (k: keyof typeof p, v: string) => setLibrary((l) => ({ ...l, profile: { ...l.profile, [k]: v } }));

  const backup = () => downloadBackup(lib, apps);
  const restore = async (file: File) => {
    try {
      const data: unknown = JSON.parse(await file.text());
      if (isContentLibrary(data)) return toast("That's a career content library, not a backup. Use Import a resume to add it.");
      const problem = backupProblem(data);
      if (problem) return toast(problem);
      const contents = readBackup(data);
      if (!contents) throw new Error("Not an Elevé backup");
      if (!window.confirm("Add the career library and applications in this backup to the ones on this device? Nothing here is removed.")) return;
      await takeSnapshot("restore");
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

  const sections: { id: string; label: string; count?: number }[] = [
    { id: "contact", label: "Contact" },
    { id: "experience", label: "Experience", count: size.roles },
    { id: "projects", label: "Projects", count: size.projects },
    { id: "skills", label: "Skills", count: size.skills },
    { id: "education", label: "Education", count: size.credentials },
    { id: "headlines", label: "Headlines and summaries", count: lib.headlines.length + lib.summaries.length },
    { id: "letter", label: "Letter paragraphs", count: letters.length },
    { id: "data", label: "Backup and data" },
  ];

  return (
    <div className="grid gap-5 pb-16 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
      <nav aria-label="Library sections" className="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
          {sections.map((s) => (
            <li key={s.id} className="shrink-0">
              <a href={`#${s.id}`} className="flex min-h-10 items-center justify-between gap-3 rounded-[12px] px-3 py-2 text-sm font-semibold text-muted transition hover:bg-wash hover:text-fg">
                {s.label}
                {s.count != null && <span className="tabular-nums text-[12px] font-medium">{s.count}</span>}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0 space-y-5">
        <header className="tile tint-rise flex flex-wrap items-end justify-between gap-4 bg-sand p-5 sm:p-8">
          <div className="min-w-0">
            <h1 className="display text-[40px] leading-none sm:text-[56px]">Library</h1>
            <p className="mt-3 max-w-xl text-muted">Everything a packet can use. Write each thing once; Elevé picks what fits each job and never adds what isn&apos;t here.</p>
            {size.roles + size.achievements + size.skills > 0 && (
              <p className="label-quiet mt-2">
                {plural(size.roles, "role")} · {plural(size.achievements, "line")} · {plural(size.skills, "skill")} · {plural(letters.length, "letter paragraph")}
              </p>
            )}
          </div>
          <button className="btn btn-primary" onClick={() => setImportOpen(true)}>
            Import a resume
          </button>
        </header>

        <Section id="contact" title="Contact details" hint="Shown at the top of every resume and letter.">
          <p className="mb-4 rounded-[12px] bg-wash px-3.5 py-2.5 text-sm">
            <strong className="font-semibold">Stored only in this browser.</strong> Your contact details are never sent to us or anyone else. Elevé has no server and no account. They only leave this device when you send a packet yourself.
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
          id="experience"
          title="Experience"
          hint="Lines are the building blocks of every resume. Write more than fit: each job gets the most relevant, and the rest wait to be swapped in."
          action={
            <button className="btn btn-sm" onClick={() => setRoleForm({})}>
              + Add a role
            </button>
          }
        >
          {lib.roles.length === 0 && <p className="text-sm text-muted">No roles yet. Import a resume or add one.</p>}
          <div className="space-y-4">
            {lib.roles.map((r, i) => {
              const lines = r.achievements.filter((a) => a.text.trim()).length;
              return (
                <div key={r.id} className="rounded-[16px] bg-wash p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{roleLabel(r)}</h3>
                      <p className="text-xs text-muted">{[[r.start, r.end].filter(Boolean).join(" – "), r.location, plural(lines, "line")].filter(Boolean).join(" · ")}</p>
                      <TagList tags={r.tags} target={{ kind: "role", id: r.id }} />
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button className="btn btn-sm bg-transparent" onClick={() => setRoleForm({ role: r })} aria-label={`Edit ${roleLabel(r)}`}>
                        Edit
                      </button>
                      <button
                        className="btn btn-sm bg-transparent text-bad"
                        aria-label={`Delete ${roleLabel(r)}`}
                        onClick={() => window.confirm(`Delete ${roleLabel(r)} and its lines from your library? Applications you already sent keep their copy.`) && setLibrary((l) => ({ ...l, roles: l.roles.filter((x) => x.id !== r.id) }))}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {i === 0 && lines > 0 && lines < LINES_FOR_CHOICE && (
                    <p className="mt-3 rounded-[10px] bg-st-send px-3 py-2 text-[13px]">
                      Add {plural(LINES_FOR_CHOICE - lines, "more line")} to your latest role so each packet has lines to swap in.
                    </p>
                  )}
                  <AchievementList items={r.achievements} onAdd={(t) => setLibrary((l) => addAchievement(l, { kind: "role", id: r.id }, t, "manual").library)} />
                </div>
              );
            })}
          </div>
        </Section>

        <Section
          id="projects"
          title="Projects"
          hint="Personal, open-source, freelance or portfolio work. Shown when they fit the job."
          action={
            <button className="btn btn-sm" onClick={() => setLibrary((l) => ({ ...l, projects: [...l.projects, newProject({ name: "New project" })] }))}>
              + Add a project
            </button>
          }
        >
          {lib.projects.length === 0 && <p className="text-sm text-muted">No projects yet.</p>}
          <div className="space-y-4">
            {lib.projects.map((pr, i) => (
              <div key={pr.id} className="space-y-3 rounded-[16px] bg-wash p-4 sm:p-5">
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
                <TagList tags={pr.tags} target={{ kind: "project", id: pr.id }} />
                <AchievementList items={pr.achievements} onAdd={(t) => setLibrary((l) => addAchievement(l, { kind: "project", id: pr.id }, t, "manual").library)} />
                <button className="text-xs text-bad hover:underline" onClick={() => window.confirm(`Delete ${pr.name}?`) && setLibrary((l) => ({ ...l, projects: l.projects.filter((x) => x.id !== pr.id) }))}>
                  Delete project
                </button>
              </div>
            ))}
          </div>
          {lib.loose.length > 0 && (
            <div className="mt-5">
              <h3 className="font-semibold">Other lines</h3>
              <p className="text-sm text-muted">Lines not linked to a role yet, such as volunteering or study.</p>
              <div className="mt-2 rounded-[16px] bg-wash p-4">
                <AchievementList items={lib.loose} onAdd={(t) => setLibrary((l) => addAchievement(l, { kind: "loose" }, t, "manual").library)} />
              </div>
            </div>
          )}
        </Section>

        <Section id="skills" title="Skills" hint="Tools, technologies and strengths. Each resume puts the ones the job asks for first.">
          <div className="flex flex-wrap gap-1.5">
            {lib.skills.map((s) => (
              <span key={s} className="inline-flex flex-wrap items-center gap-1">
                <Chip onRemove={() => setLibrary((l) => removeSkill(l, s))} removeLabel={`Remove ${s}`}>
                  {s}
                </Chip>
                <TagList tags={lib.skillTags?.[s.toLowerCase()]} target={{ kind: "skill", skill: s }} inline />
              </span>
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

        <Section id="education" title="Education and certifications">
          <ul className="space-y-2">
            {lib.credentials.map((c, i) => (
              <li key={c.id} className="rounded-[14px] bg-wash p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_90px_auto] sm:items-end">
                <Field label={c.kind === "education" ? "Degree" : "Certification"} value={c.title} onChange={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, title: v } : x)) }))} />
                <Field label={c.kind === "education" ? "School" : "Issuer"} value={c.org} onChange={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, org: v } : x)) }))} />
                <Field label="Year" value={c.year} onChange={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, year: v } : x)) }))} />
                <button className="btn-icon text-bad" aria-label={`Delete ${c.title || (c.kind === "education" ? "education" : "certification")}`} onClick={() => setLibrary((l) => ({ ...l, credentials: l.credentials.filter((x) => x.id !== c.id) }))}>
                  ✕
                </button>
                </div>
                <TagList tags={c.tags} target={{ kind: "credential", id: c.id }} />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button className="btn btn-sm" onClick={() => setLibrary((l) => ({ ...l, credentials: [...l.credentials, newCredential("education", "")] }))}>
              + Education
            </button>
            <button className="btn btn-sm" onClick={() => setLibrary((l) => ({ ...l, credentials: [...l.credentials, newCredential("certification", "")] }))}>
              + Certification
            </button>
          </div>
        </Section>

        <Section id="headlines" title="Headlines and summaries" hint="Write a few for the kinds of jobs you apply to. Each packet starts with the closest one, and the others are a tap away.">
          <h3 className="label-quiet mb-2">Headlines · {lib.headlines.length}</h3>
          <ul className="space-y-2">
            {lib.headlines.map((h) => (
              <li key={h.id}>
                <div className="flex gap-2">
                <input className="input" aria-label="Headline" value={h.text} onChange={(e) => setLibrary((l) => ({ ...l, headlines: l.headlines.map((x) => (x.id === h.id ? { ...x, text: e.target.value } : x)) }))} onBlur={(e) => setLibrary((l) => updateVariant(l, "headlines", h.id, e.target.value))} />
                <button className="btn-icon" aria-label={`Delete headline ${h.text}`} onClick={() => setLibrary((l) => removeVariant(l, "headlines", h.id))}>
                  ✕
                </button>
                </div>
                <TagList tags={h.tags} target={{ kind: "headline", id: h.id }} />
              </li>
            ))}
          </ul>
          <AddForm label="New headline" placeholder="e.g. Platform Engineer" button="Add headline" onAdd={(t) => setLibrary((l) => addHeadline(l, t, ""))} />

          <h3 className="label-quiet mt-6 mb-2">Summaries · {lib.summaries.length}</h3>
          <ul className="space-y-2">
            {lib.summaries.map((s) => (
              <li key={s.id}>
                <div className="flex gap-2">
                <AutoTextarea aria-label="Summary" value={s.text} onChange={(v) => setLibrary((l) => ({ ...l, summaries: l.summaries.map((x) => (x.id === s.id ? { ...x, text: v } : x)) }))} onBlur={(e) => setLibrary((l) => updateVariant(l, "summaries", s.id, e.target.value))} />
                <button className="btn-icon" aria-label="Delete summary" onClick={() => setLibrary((l) => removeVariant(l, "summaries", s.id))}>
                  ✕
                </button>
                </div>
                <TagList tags={s.tags} target={{ kind: "summary", id: s.id }} />
              </li>
            ))}
          </ul>
          <AddForm label="New summary" placeholder="Two or three sentences about what you do best" button="Add summary" multiline onAdd={(t) => setLibrary((l) => addSummary(l, t, ""))} />
        </Section>

        <Section id="letter" title="Letter paragraphs" tone="bg-st-letter" hint="Cover letters are put together from these. Write {company} and {role} where the employer's name and the job title go; they're filled in for each posting.">
          {LETTER_PARTS.map((part) => {
            const list = letters.filter((x) => x.part === part);
            return (
              <div key={part} className="mb-6 last:mb-0">
                <h3 className="font-semibold">
                  {PART[part].title} · {list.length}
                </h3>
                <p className="mb-2 text-sm text-muted">{PART[part].hint}</p>
                <ul className="space-y-2">
                  {list.map((x) => (
                    <li key={x.id} className="rounded-[14px] bg-bg p-3">
                      <AutoTextarea
                        aria-label={`${PART[part].one} paragraph`}
                        value={x.text}
                        onChange={(v) => setLibrary((l) => ({ ...l, letterParagraphs: (l.letterParagraphs ?? []).map((y) => (y.id === x.id ? { ...y, text: v } : y)) }))}
                        onBlur={(e) => setLibrary((l) => (e.target.value.trim() ? updateLetterParagraph(l, x.id, { text: e.target.value }) : removeLetterParagraph(l, x.id)))}
                      />
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                        <label className="flex items-center gap-1.5">
                          <span className="text-muted">Use as</span>
                          <select className="input h-8 w-auto py-0 text-[13px]" value={x.part} onChange={(e) => setLibrary((l) => updateLetterParagraph(l, x.id, { part: e.target.value as LetterPart }))}>
                            {LETTER_PARTS.map((pp) => (
                              <option key={pp} value={pp}>
                                {PART[pp].one}
                              </option>
                            ))}
                          </select>
                        </label>
                        {x.skills.length > 0 && <span className="text-muted">Speaks to {x.skills.slice(0, 4).join(", ")}</span>}
                        <button className="ml-auto text-bad hover:underline" onClick={() => setLibrary((l) => removeLetterParagraph(l, x.id))}>
                          Delete
                        </button>
                      </div>
                      <TagList tags={x.tags} target={{ kind: "letter", id: x.id }} held={unfillable(x.text) ? `Not used in packets until ${unfillable(x.text)} is replaced` : undefined} />
                    </li>
                  ))}
                </ul>
                <AddForm
                  label={`New ${PART[part].one.toLowerCase()} paragraph`}
                  placeholder={part === "opening" ? "I'd like to join {company} as its {role} because…" : part === "closing" ? "Thank you for reading. I'd be glad to talk about how I could help {company}." : "At my last job I…"}
                  button={`Add ${PART[part].one.toLowerCase()}`}
                  multiline
                  onAdd={(t) => setLibrary((l) => addLetterParagraph(l, t, part))}
                />
              </div>
            );
          })}
        </Section>

        <Section id="data" title="Backup and data" tone="bg-st-send" hint="Everything lives on this device. Save a backup file to keep it safe, or to move it to another browser or the iPhone app (in the app: Career library, Backup, Restore from a backup).">
          <StorageProtection />
          <p className="mb-3 text-sm">{lastBackup ? `Last backup ${timeAgo(lastBackup)}.` : "No backup yet."}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={backup}>
              Download backup
            </button>
            <button className="btn" onClick={() => restoreRef.current?.click()}>
              Restore from backup
            </button>
            <input ref={restoreRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Backup file" onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
          </div>
          <SnapshotList />
          <h3 className="mt-6 font-semibold">Start fresh</h3>
          <p className="mb-2 text-sm text-muted">Erase your career library and every application from this browser, as if you had never used Elevé.</p>
          <button className="btn text-bad" onClick={startFresh}>
            Erase everything…
          </button>
        </Section>
      </div>

      <ImportResume open={importOpen} onClose={() => setImportOpen(false)} />
      {roleForm && <RoleForm open onClose={() => setRoleForm(null)} role={roleForm.role} />}
    </div>
  );
}

/**
 * Informational tags from an import, such as "status: review" or "stage:
 * prototype". The status decides whether packets use the item: ready or done
 * means yes, review or planned means not yet. Other tags are notes; × removes one.
 */
function TagList({ tags, target, inline = false, held: heldBy }: { tags?: string[]; target: Tagged; inline?: boolean; held?: string }) {
  const setLibrary = useCareer((s) => s.setLibrary);
  if (!tags?.length && !heldBy) return null;
  const status = statusOf(tags);
  const held = isHeld(tags);
  const Wrap = inline ? "span" : "div";
  const choices = status && !STATUS_CHOICES.includes(status) ? [status, ...STATUS_CHOICES] : STATUS_CHOICES;
  return (
    <Wrap className={`flex flex-wrap items-center gap-1 ${inline ? "" : "mt-1.5"}`}>
      {(tags ?? []).map((t) =>
        isStatusTag(t) ? (
          <label key={t} className={`inline-flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-2 text-[11px] leading-4 ${held ? "border-warn/30 bg-warn-soft text-warn" : "border-line bg-surface-2 text-muted"}`}>
            <span>status</span>
            <select
              className="rounded bg-transparent font-semibold focus:outline-none"
              value={status ?? ""}
              aria-label="Status"
              onChange={(e) => setLibrary((l) => setTagStatus(l, target, e.target.value))}
            >
              {choices.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span key={t} title={t} className={`inline-flex max-w-full items-center gap-0.5 rounded-full border py-0.5 pr-0.5 pl-2 text-[11px] leading-4 ${/^fill in:/.test(t) ? "border-warn/30 bg-warn-soft text-warn" : "border-line bg-surface-2 text-muted"}`}>
            <span className="truncate">{t.length > 90 ? `${t.slice(0, 88)}…` : t}</span>
            <button type="button" className="grid h-5 w-5 shrink-0 place-items-center rounded-full opacity-70 hover:bg-fg/10 hover:opacity-100" aria-label={`Remove tag ${t}`} onClick={() => setLibrary((l) => removeTag(l, target, t))}>
              ×
            </button>
          </span>
        ),
      )}
      {(held || heldBy) && <span className="text-[11px] text-warn">{held ? "Not used in packets until it's ready or done" : heldBy}</span>}
    </Wrap>
  );
}

function Section({ id, title, hint, action, tone = "bg-st-resume", children }: { id: string; title: string; hint?: string; action?: React.ReactNode; tone?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`tile scroll-mt-20 p-5 sm:p-7 ${tone}`}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="display text-[26px] leading-tight">
            {title}
          </h2>
          {hint && <p className="mt-1 max-w-2xl text-sm text-muted">{hint}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function AddForm({ label, placeholder, button, multiline = false, onAdd }: { label: string; placeholder: string; button: string; multiline?: boolean; onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  const submit = () => {
    if (!text.trim()) return;
    onAdd(text.trim());
    setText("");
  };
  return (
    <form
      className={`mt-3 flex gap-2 ${multiline ? "flex-col items-start" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {multiline ? (
        <AutoTextarea className="w-full" minRows={2} aria-label={label} placeholder={placeholder} value={text} onChange={setText} />
      ) : (
        <input className="input" aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      )}
      <button className="btn btn-sm shrink-0" disabled={!text.trim()}>
        {button}
      </button>
    </form>
  );
}

function AchievementList({ items, onAdd }: { items: Achievement[]; onAdd: (text: string) => void }) {
  const setLibrary = useCareer((s) => s.setLibrary);
  const [text, setText] = useState("");
  const [wordingFor, setWordingFor] = useState<string | null>(null);
  return (
    <div className="mt-3">
      <ul className="space-y-3">
        {items.map((a) => (
          <li key={a.id} className="group">
            <div className="flex gap-2">
              <span className="pt-2.5 text-muted" aria-hidden>
                •
              </span>
              <div className="min-w-0 flex-1">
                <AutoTextarea value={a.text} onChange={(v) => setLibrary((l) => updateAchievement(l, a.id, v))} aria-label="Achievement" />
                <TagList tags={a.tags} target={{ kind: "achievement", id: a.id }} />
                <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted">
                  {[a.skills.slice(0, 4).join(", "), a.usedIn.length ? `used in ${plural(a.usedIn.length, "application")}` : ""].filter(Boolean).join(" · ")}
                  <button className="font-semibold text-fg/70 hover:text-fg" onClick={() => setWordingFor(wordingFor === a.id ? null : a.id)} aria-expanded={wordingFor === a.id}>
                    + Another wording
                  </button>
                </p>
              </div>
              <button className="btn-icon opacity-60 group-hover:opacity-100" aria-label="Delete achievement" onClick={() => setLibrary((l) => removeAchievement(l, a.id))}>
                ✕
              </button>
            </div>
            {(a.variants.length > 0 || wordingFor === a.id) && (
              <div className="mt-1.5 ml-5 space-y-1.5 border-l-2 border-rule pl-3">
                {a.variants.map((v, i) => (
                  // Keyed by the wording, not only its place: when emptying one removes it, its delete button
                  // goes with it instead of staying behind for the next wording.
                  <div key={`${a.id}-${v.at}-${i}`} className="flex gap-2">
                    <AutoTextarea className="text-sm" aria-label="Other wording" value={v.text} onChange={(t) => setLibrary((l) => setWordingText(l, a.id, i, t))} onBlur={(e) => setLibrary((l) => updateWording(l, a.id, i, e.target.value))} />
                    <button className="btn-icon opacity-60 hover:opacity-100" aria-label="Delete this wording" onMouseDown={(e) => e.preventDefault()} onClick={() => setLibrary((l) => removeWording(l, a.id, i, v.at))}>
                      ✕
                    </button>
                  </div>
                ))}
                {wordingFor === a.id && (
                  <AddForm
                    label="New wording of this line"
                    placeholder="The same fact, said another way for a different kind of job"
                    button="Add wording"
                    onAdd={(t) => {
                      setLibrary((l) => addWording(l, a.id, t, ""));
                      setWordingFor(null);
                    }}
                  />
                )}
                {a.variants.length > 0 && wordingFor !== a.id && <p className="text-[12px] text-muted">Other wordings of the same fact. A packet can use any one of them.</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onAdd(text);
          setText("");
        }}
      >
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a line: what you did and what came of it" aria-label="New achievement" />
        <button className="btn" disabled={!text.trim()}>
          Add
        </button>
      </form>
    </div>
  );
}
