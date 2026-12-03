"use client";

import { useState } from "react";
import type { Resume } from "@/lib/types";
import { uid } from "@/lib/resume";
import { containsAny, type Keyword } from "@/lib/keywords";
import { AutoTextarea, Field, toast } from "./ui";
import { useLibrary } from "@/lib/library";
import { SNIPPET_MIME, hasType, readSnippet } from "@/lib/dnd";
import type { SnippetKind } from "@/lib/types";

function saveToLibrary(kind: SnippetKind, text: string, context: string) {
  if (!text.trim()) return toast("Nothing to save yet");
  toast(useLibrary.getState().save(kind, text, context) ? "Saved to your library" : "Already in your library");
}

/** Props that make an element accept library snippets of one kind. */
function snippetDrop(kind: SnippetKind, onDrop: (text: string) => void) {
  return {
    onDragOver: (e: React.DragEvent) => {
      if (hasType(e, SNIPPET_MIME)) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    },
    onDrop: (e: React.DragEvent) => {
      const sn = readSnippet(e);
      if (!sn) return;
      e.preventDefault();
      e.stopPropagation();
      if (sn.kind !== kind) return toast(`Drop ${sn.kind}s onto the ${sn.kind === "skill" ? "skills" : sn.kind} section`);
      onDrop(sn.text);
      useLibrary.getState().markUsed(sn.id);
    },
  };
}
import { SkillGroups } from "./SkillGroups";

type Update = (fn: (draft: Resume) => void) => void;

function move<T>(arr: T[], from: number, to: number) {
  if (to < 0 || to >= arr.length) return;
  const [item] = arr.splice(from, 1);
  arr.splice(to, 0, item);
}

function Section({
  title,
  action,
  children,
  defaultOpen = true,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <button className="section-title flex items-center gap-2" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <span className={`text-muted transition ${open ? "rotate-90" : ""}`}>▸</span>
          {title}
        </button>
        {open && action}
      </div>
      {open && <div className="mt-3 space-y-3">{children}</div>}
    </section>
  );
}

function RowControls({
  index,
  length,
  onMove,
  onDelete,
  label,
}: {
  index: number;
  length: number;
  onMove: (to: number) => void;
  onDelete: () => void;
  label: string;
}) {
  return (
    <div className="flex shrink-0 items-start">
      <button className="btn-icon" disabled={index === 0} onClick={() => onMove(index - 1)} aria-label={`Move ${label} up`} title="Move up">
        ↑
      </button>
      <button className="btn-icon" disabled={index === length - 1} onClick={() => onMove(index + 1)} aria-label={`Move ${label} down`} title="Move down">
        ↓
      </button>
      <button className="btn-icon hover:text-bad" onClick={onDelete} aria-label={`Delete ${label}`} title="Delete">
        ✕
      </button>
    </div>
  );
}

function KeywordHint({ text, keywords }: { text: string; keywords: Keyword[] }) {
  if (!keywords.length || !text.trim()) return null;
  const lower = text.toLowerCase();
  const hits = keywords.filter((k) => containsAny(lower, k.aliases));
  if (!hits.length) return null;
  return (
    <p className="mt-0.5 text-[11px] text-good" title="Job posting keywords in this line">
      ✓ {hits.map((k) => k.term).join(", ")}
    </p>
  );
}

function BulletList({
  items,
  onChange,
  keywords,
  placeholder,
  libraryContext,
}: {
  items: string[];
  onChange: (fn: (items: string[]) => void) => void;
  keywords: Keyword[];
  placeholder: string;
  /** When set, bullets get a "save to library" button and accept dropped library bullets. */
  libraryContext?: string;
}) {
  const drop =
    libraryContext !== undefined
      ? snippetDrop("bullet", (text) =>
          onChange((arr) => {
            const empty = arr.findIndex((b) => !b.trim());
            if (empty >= 0) arr[empty] = text;
            else arr.push(text);
          }),
        )
      : {};
  return (
    <div className="space-y-1.5" {...drop}>
      {items.map((b, i) => (
        <div key={i} className="flex items-start gap-1">
          <span className="mt-2 text-muted">•</span>
          <div className="min-w-0 flex-1">
            <AutoTextarea
              value={b}
              placeholder={placeholder}
              onChange={(v) => onChange((arr) => void (arr[i] = v))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  onChange((arr) => void arr.splice(i + 1, 0, ""));
                  requestAnimationFrame(() => {
                    const areas = (e.target as HTMLElement).closest(".space-y-1\\.5")?.querySelectorAll("textarea");
                    (areas?.[i + 1] as HTMLTextAreaElement | undefined)?.focus();
                  });
                }
              }}
            />
            <KeywordHint text={b} keywords={keywords} />
          </div>
          {libraryContext !== undefined && (
            <button className="btn-icon mt-0.5 hover:text-accent" onClick={() => saveToLibrary("bullet", b, libraryContext)} title="Save to library" aria-label="Save bullet to library">
              ☆
            </button>
          )}
          <RowControls
            index={i}
            length={items.length}
            label="bullet"
            onMove={(to) => onChange((arr) => move(arr, i, to))}
            onDelete={() => onChange((arr) => void arr.splice(i, 1))}
          />
        </div>
      ))}
      <button className="btn btn-ghost text-accent" onClick={() => onChange((arr) => void arr.push(""))}>
        + Add bullet
      </button>
    </div>
  );
}

export function ResumeForm({ resume: r, update, keywords }: { resume: Resume; update: Update; keywords: Keyword[] }) {
  const set = <K extends keyof Resume["basics"]>(key: K) => (v: Resume["basics"][K]) => update((d) => void (d.basics[key] = v));

  return (
    <div className="space-y-4">
      <Section title="Contact & headline">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" value={r.basics.name} onChange={set("name")} />
          <Field label="Headline / title" value={r.basics.headline} onChange={set("headline")} placeholder="Senior Full-Stack Engineer" />
          <Field label="Email" type="email" value={r.basics.email} onChange={set("email")} />
          <Field label="Phone" value={r.basics.phone} onChange={set("phone")} />
          <Field label="Location" value={r.basics.location} onChange={set("location")} placeholder="City, Country or Remote" />
          <Field
            label="Links (comma separated)"
            value={r.basics.links.join(", ")}
            onChange={(v) => update((d) => void (d.basics.links = v.split(",").map((s) => s.trim()).filter(Boolean)))}
            placeholder="linkedin.com/in/you, github.com/you"
          />
        </div>
      </Section>

      <Section
        title="Summary"
        action={
          <button className="btn btn-ghost text-accent" onClick={() => saveToLibrary("summary", r.basics.summary, r.label)} title="Keep this summary to reuse later">
            ☆ Save to library
          </button>
        }
      >
        <div
          {...snippetDrop("summary", (text) => {
            update((d) => {
              if (d.basics.summary.trim()) useLibrary.getState().save("summary", d.basics.summary, d.label);
              d.basics.summary = text;
            });
            toast("Summary swapped (the old one is saved in your library)");
          })}
        >
        <AutoTextarea
          value={r.basics.summary}
          onChange={set("summary")}
          minRows={3}
          placeholder="2-3 sentences: title, years of experience, core stack, what you're known for. Drop keywords here."
        />
        </div>
        <KeywordHint text={r.basics.summary} keywords={keywords} />
      </Section>

      <Section
        title={`Experience (${r.experience.length})`}
        action={
          <button
            className="btn btn-ghost text-accent"
            onClick={() =>
              update((d) => void d.experience.unshift({ id: uid(), company: "", role: "", location: "", start: "", end: "Present", bullets: [""] }))
            }
          >
            + Add position
          </button>
        }
      >
        {r.experience.map((e, i) => (
          <div key={e.id} className="rounded-lg border border-line bg-surface-2/50 p-3">
            <div className="flex items-start gap-2">
              <div className="grid flex-1 gap-2 sm:grid-cols-2">
                <Field label="Role" value={e.role} onChange={(v) => update((d) => void (d.experience[i].role = v))} />
                <Field label="Company" value={e.company} onChange={(v) => update((d) => void (d.experience[i].company = v))} />
                <Field label="Location" value={e.location} onChange={(v) => update((d) => void (d.experience[i].location = v))} />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Start" value={e.start} placeholder="Mar 2022" onChange={(v) => update((d) => void (d.experience[i].start = v))} />
                  <Field label="End" value={e.end} placeholder="Present" onChange={(v) => update((d) => void (d.experience[i].end = v))} />
                </div>
              </div>
              <RowControls
                index={i}
                length={r.experience.length}
                label="position"
                onMove={(to) => update((d) => move(d.experience, i, to))}
                onDelete={() => {
                  if (confirm(`Delete ${e.role || "this position"}?`)) update((d) => void d.experience.splice(i, 1));
                }}
              />
            </div>
            <div className="mt-3">
              <span className="label">Achievements (Enter adds a bullet)</span>
              <BulletList
                items={e.bullets}
                keywords={keywords}
                placeholder="Built X using Y, resulting in Z (add a number)"
                libraryContext={[e.company, e.role].filter(Boolean).join(" – ")}
                onChange={(fn) => update((d) => fn(d.experience[i].bullets))}
              />
            </div>
          </div>
        ))}
      </Section>

      <Section title="Skills">
        <SkillGroups resume={r} update={update} keywords={keywords} />
      </Section>

      <Section
        title="Education"
        action={
          <button className="btn btn-ghost text-accent" onClick={() => update((d) => void d.education.push({ id: uid(), school: "", degree: "", year: "" }))}>
            + Add
          </button>
        }
      >
        {r.education.map((e, i) => (
          <div key={e.id} className="flex items-end gap-2">
            <div className="grid flex-1 gap-2 sm:grid-cols-[2fr_2fr_1fr]">
              <Field label="Degree / program" value={e.degree} onChange={(v) => update((d) => void (d.education[i].degree = v))} />
              <Field label="School" value={e.school} onChange={(v) => update((d) => void (d.education[i].school = v))} />
              <Field label="Year" value={e.year} onChange={(v) => update((d) => void (d.education[i].year = v))} />
            </div>
            <RowControls
              index={i}
              length={r.education.length}
              label="education"
              onMove={(to) => update((d) => move(d.education, i, to))}
              onDelete={() => update((d) => void d.education.splice(i, 1))}
            />
          </div>
        ))}
      </Section>

      <Section
        title="Extra sections"
        defaultOpen={r.sections.length > 0}
        action={
          <button
            className="btn btn-ghost text-accent"
            onClick={() => update((d) => void d.sections.push({ id: uid(), title: "Certifications", items: [""] }))}
          >
            + Add section
          </button>
        }
      >
        {!r.sections.length && <p className="text-sm text-muted">Certifications, projects, publications, languages, volunteering…</p>}
        {r.sections.map((s, i) => (
          <div key={s.id} className="rounded-lg border border-line bg-surface-2/50 p-3">
            <div className="flex items-end gap-2">
              <Field className="flex-1" label="Section title" value={s.title} onChange={(v) => update((d) => void (d.sections[i].title = v))} />
              <RowControls
                index={i}
                length={r.sections.length}
                label="section"
                onMove={(to) => update((d) => move(d.sections, i, to))}
                onDelete={() => update((d) => void d.sections.splice(i, 1))}
              />
            </div>
            <div className="mt-2">
              <BulletList items={s.items} keywords={keywords} placeholder="Item" onChange={(fn) => update((d) => fn(d.sections[i].items))} />
            </div>
          </div>
        ))}
      </Section>
    </div>
  );
}
