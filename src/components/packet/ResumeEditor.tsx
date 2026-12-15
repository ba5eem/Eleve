"use client";

import { useState } from "react";
import type { Draft, DraftBullet } from "@/lib/engine/application";
import type { Alternative } from "@/lib/engine/generate";
import {
  addBullet, bulletChoices, choicesFor, editBullet, moveBullet, removeBullet, replaceBullet, setHeadline, setIncluded, setSummary,
} from "@/lib/engine/edit";
import { contactLine, dateRange } from "@/lib/export/text";
import type { Resume } from "@/lib/types";
import { EditPanel } from "./EditPanel";

type Change = (draft: Draft, label: string) => void;

const short = (t: string) => (t.length > 48 ? `${t.slice(0, 46).trimEnd()}…` : t);

/**
 * The resume as a document you edit in place. Tap a line to see the other
 * lines from the same role, ranked for this job, or to reword, move or
 * remove it. Nothing here writes to the library.
 */
export function ResumeEditor({
  draft,
  resume,
  pool,
  headlines,
  summaries,
  onChange,
  onKeep,
}: {
  draft: Draft;
  resume: Resume;
  pool: Record<string, Alternative[]>;
  headlines: Alternative[];
  summaries: Alternative[];
  onChange: Change;
  /** Save a new wording to the library: as another wording of a line, or as a headline or summary. */
  onKeep?: (what: { kind: "line"; sourceId: string } | { kind: "headline" } | { kind: "summary" }, text: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const b = resume.basics;
  const contact = contactLine(resume);
  const toggle = (key: string) => setOpen((o) => (o === key ? null : key));
  const close = (key: string) => {
    setOpen(null);
    requestAnimationFrame(() => document.getElementById(`trigger-${key}`)?.focus());
  };
  const change: Change = (d, label) => {
    onChange(d, label);
    setOpen(null);
  };

  const h = (children: React.ReactNode) => (
    <h3 className="mt-5 mb-2 border-b border-neutral-300 pb-1 text-[13px] font-bold tracking-wider text-neutral-800 uppercase">{children}</h3>
  );

  const line = (k: string, children: React.ReactNode, label?: string) => (
    <button
      id={`trigger-${k}`}
      aria-expanded={open === k}
      aria-controls={open === k ? `panel-${k}` : undefined}
      aria-label={label}
      onClick={() => toggle(k)}
      className={`-mx-1.5 w-[calc(100%+0.75rem)] rounded-md px-1.5 py-0.5 text-left transition hover:bg-st-match/60 focus-visible:bg-st-match/60 ${open === k ? "bg-st-match" : ""}`}
    >
      {children}
    </button>
  );

  const owners = (ownerId: string, bullets: DraftBullet[], kind: "role" | "project") => {
    const choices = bulletChoices(pool[ownerId], draft);
    const addKey = `add-${ownerId}`;
    return (
      <>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          {bullets.map((x, i) => {
            const k = `b-${x.id}`;
            return (
              <li key={x.id}>
                {line(k, x.text)}
                {open === k && (
                  <EditPanel
                    id={`panel-${k}`}
                    label="Options for this line"
                    text={x.text}
                    choices={choicesFor(pool[ownerId], draft, x)}
                    choiceTitle={`Other wordings and lines from this ${kind}`}
                    onPick={(alt) => change(replaceBullet(draft, ownerId, x.id, alt), `Swapped “${short(x.text)}”`)}
                    onSave={(t) => change(editBullet(draft, ownerId, x.id, t), "Reworded a line")}
                    keep={onKeep && x.sourceId ? { label: "Also keep this wording in my library", onKeep: (t) => onKeep({ kind: "line", sourceId: x.sourceId! }, t) } : undefined}
                    onUp={i > 0 ? () => onChange(moveBullet(draft, ownerId, x.id, -1), "Moved a line up") : undefined}
                    onDown={i < bullets.length - 1 ? () => onChange(moveBullet(draft, ownerId, x.id, 1), "Moved a line down") : undefined}
                    onRemove={() => change(removeBullet(draft, ownerId, x.id), `Removed “${short(x.text)}”`)}
                    onClose={() => close(k)}
                  />
                )}
              </li>
            );
          })}
        </ul>
        {choices.length > 0 && (
          <div className="pl-5">
            <button
              id={`trigger-${addKey}`}
              aria-expanded={open === addKey}
              className="mt-1 rounded-full px-2 py-0.5 font-sans text-[12px] font-semibold text-muted transition hover:bg-st-match/60 hover:text-fg"
              onClick={() => toggle(addKey)}
            >
              + Add a line ({choices.length} more in your library)
            </button>
            {open === addKey && (
              <EditPanel
                id={`panel-${addKey}`}
                label="Add a line"
                choices={choices}
                choiceTitle={`Lines from this ${kind}`}
                pickVerb="Add"
                onPick={(alt) => change(addBullet(draft, ownerId, alt), `Added “${short(alt.text)}”`)}
                onClose={() => close(addKey)}
              />
            )}
          </div>
        )}
      </>
    );
  };

  const hiddenRoles = draft.roles.filter((r) => !r.include);
  const shownProjects = draft.projects.filter((p) => p.include);
  const hiddenProjects = draft.projects.filter((p) => !p.include);

  return (
    <article className="mx-auto w-full max-w-[816px] bg-white px-5 py-6 font-[Helvetica,Arial,sans-serif] text-[13px] leading-snug text-neutral-900 sm:px-10 sm:py-9">
      <h2 className="text-[26px] leading-tight font-bold">{b.name || "Your Name"}</h2>
      <div className="mt-0.5 text-[15px] text-neutral-600">
        {line("headline", draft.headline || <span className="italic">Add a headline</span>, draft.headline ? undefined : "Add a headline")}
        {open === "headline" && (
          <EditPanel
            id="panel-headline"
            label="Options for the headline"
            text={draft.headline}
            multiline={false}
            choices={headlines.filter((h) => h.text !== draft.headline)}
            choiceTitle="Your other headlines"
            onPick={(alt) => change(setHeadline(draft, alt.text), "Changed the headline")}
            onSave={(t) => change(setHeadline(draft, t), "Reworded the headline")}
            keep={onKeep ? { label: "Also add it to my headlines", onKeep: (t) => onKeep({ kind: "headline" }, t) } : undefined}
            onClose={() => close("headline")}
          />
        )}
      </div>
      {contact && <p className="mt-1 text-[12px] text-neutral-600">{contact}</p>}

      {h("Summary")}
      {line("summary", draft.summary || <span className="text-neutral-500 italic">Add a summary</span>, draft.summary ? undefined : "Add a summary")}
      {open === "summary" && (
        <EditPanel
          id="panel-summary"
          label="Options for the summary"
          text={draft.summary}
          choices={summaries.filter((s) => s.text !== draft.summary)}
          choiceTitle="Your other summaries"
          onPick={(alt) => change(setSummary(draft, alt.text), "Changed the summary")}
          onSave={(t) => change(setSummary(draft, t), "Reworded the summary")}
          keep={onKeep ? { label: "Also add it to my summaries", onKeep: (t) => onKeep({ kind: "summary" }, t) } : undefined}
          onRemove={draft.summary ? () => change(setSummary(draft, ""), "Removed the summary") : undefined}
          onClose={() => close("summary")}
        />
      )}

      {h("Experience")}
      {draft.roles
        .filter((r) => r.include)
        .map((r) => (
          <section key={r.roleId} className="group/role mb-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="font-bold">{[r.title, r.company].filter(Boolean).join(", ")}</p>
              <span className="flex items-baseline gap-2 text-[12px] text-neutral-600 italic">
                {[dateRange(r.start, r.end), r.location].filter(Boolean).join(" | ")}
                <button
                  className="rounded-full px-2 font-sans text-[11px] font-semibold text-muted not-italic opacity-70 transition group-hover/role:opacity-100 hover:bg-wash hover:text-fg focus-visible:opacity-100"
                  aria-label={`Hide ${[r.title, r.company].filter(Boolean).join(" at ")}`}
                  onClick={() => onChange(setIncluded(draft, r.roleId, false), `Hid ${r.title || "a role"}`)}
                >
                  Hide
                </button>
              </span>
            </div>
            {owners(r.roleId, r.bullets, "role")}
          </section>
        ))}
      {hiddenRoles.length > 0 && <Hidden items={hiddenRoles.map((r) => ({ id: r.roleId, name: [r.title, r.company].filter(Boolean).join(", ") }))} onShow={(id, name) => onChange(setIncluded(draft, id, true), `Showed ${name}`)} />}

      {resume.skills.some((g) => g.items.length) && (
        <>
          {h("Skills")}
          {resume.skills.filter((g) => g.items.length).map((g) => (
            <p key={g.id} className="mb-0.5">
              {g.items.join(", ")}
            </p>
          ))}
        </>
      )}

      {resume.education.length > 0 && (
        <>
          {h("Education")}
          {resume.education.map((e) => (
            <p key={e.id} className="mb-0.5">
              {[e.degree, e.school, e.year].filter(Boolean).join(", ")}
            </p>
          ))}
        </>
      )}

      {(shownProjects.length > 0 || hiddenProjects.length > 0) && (
        <>
          {h("Projects")}
          {shownProjects.map((p) => (
            <section key={p.projectId} className="group/role mb-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="font-bold">{p.name}</p>
                <button
                  className="rounded-full px-2 font-sans text-[11px] font-semibold text-muted opacity-70 transition group-hover/role:opacity-100 hover:bg-wash hover:text-fg focus-visible:opacity-100"
                  aria-label={`Hide project ${p.name}`}
                  onClick={() => onChange(setIncluded(draft, p.projectId, false), `Hid ${p.name}`)}
                >
                  Hide
                </button>
              </div>
              {p.description && <p className="text-neutral-700">{p.description}</p>}
              {owners(p.projectId, p.bullets, "project")}
            </section>
          ))}
          {hiddenProjects.length > 0 && <Hidden items={hiddenProjects.map((p) => ({ id: p.projectId, name: p.name }))} onShow={(id, name) => onChange(setIncluded(draft, id, true), `Showed ${name}`)} />}
        </>
      )}

      {resume.sections
        .filter((s) => s.id !== "projects" && s.items.length)
        .map((s) => (
          <div key={s.id}>
            {h(s.title)}
            <ul className="list-disc space-y-0.5 pl-5">
              {s.items.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        ))}
    </article>
  );
}

function Hidden({ items, onShow }: { items: { id: string; name: string }[]; onShow: (id: string, name: string) => void }) {
  return (
    <div className="mb-3 rounded-[10px] bg-wash px-3 py-2 font-sans text-[12px] text-muted">
      <span className="font-semibold">Not on this resume:</span>{" "}
      {items.map((x, i) => (
        <span key={x.id}>
          {i > 0 && " · "}
          {x.name}{" "}
          <button className="link font-semibold" aria-label={`Show ${x.name}`} onClick={() => onShow(x.id, x.name)}>
            Show
          </button>
        </span>
      ))}
    </div>
  );
}
