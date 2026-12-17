"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { analyze, draftToResume, type Application } from "@/lib/engine/application";
import { isLibraryEmpty } from "@/lib/engine/career";
import type { Generated } from "@/lib/engine/generate";
import { resumeLineFlags, scanLetter } from "@/lib/engine/scan";
import { analyzeText } from "@/lib/ats-text";
import { toPlainText } from "@/lib/export/text";
import { generatePacket } from "@/lib/generate-client";
import { reviewDoc, useCanReview } from "@/app-state/owner";
import { BulletList, DocEditor, type RenderItem } from "@/ui/DocEditor";
import type { Doc } from "@/ui/doc";
import type { DownloadFormat, ScanResult } from "@/ui/scan";
// Downloads load their PDF and Word code on first use.
const exporter = () => import("@/app-state/export");
import { useApplications, useCareer } from "@/app-state/store";
import { docToDraft, docToLetter, draftToDoc, letterAlts, letterToDoc, resumeAlts } from "@/app-state/adapt";

/* The resume and the cover letter for the open opportunity, on the engine's data. */

export interface Packet {
  /** The engine's pick for this posting and the library as it is now. */
  generated: Generated | null;
  busy: boolean;
  error: string | null;
  /**
   * Bumped when a fresh pick replaces what the editors show. A draft the user
   * has changed is saved with the opportunity and never replaced; until then
   * the resume follows the library.
   */
  seq: number;
}

export function usePacket(app: Application | null): Packet {
  const library = useCareer((s) => s.library);
  const [state, setState] = useState<Packet>({ generated: null, busy: false, error: null, seq: 0 });
  const id = app?.id;
  const posting = app?.job.posting;
  const title = app?.job.title;
  const company = app?.job.company;
  const url = app?.job.url;
  const ignored = app?.ignored;
  useEffect(() => {
    if (!id || !posting) return setState((s) => ({ ...s, generated: null, busy: false }));
    let live = true;
    setState((s) => ({ ...s, busy: true, error: null }));
    generatePacket(posting, library, { id, title, company, url, ignored })
      .then((out) => {
        if (live && out) setState((s) => ({ generated: out.result, busy: false, error: null, seq: s.seq + 1 }));
      })
      .catch(() => live && setState((s) => ({ ...s, busy: false, error: "Elevé couldn't read this posting. Try pasting it again." })));
    return () => {
      live = false;
    };
  }, [id, posting, title, company, url, ignored, library]);
  return state;
}

const FORMATS: DownloadFormat[] = ["docx", "txt"];
/** The opportunity as saved now: the editors save every change, so this is what's on screen. */
const latest = (id: string) => useApplications.getState().apps.find((a) => a.id === id);

function NoOpportunity({ what, onJobs }: { what: string; onJobs: () => void }) {
  return (
    <div className="container jobs">
      <h1>{what}</h1>
      <p className="lib__lead">Open an opportunity first. Elevé builds the {what.toLowerCase()} for that posting from your library.</p>
      <p>
        <button className="btn btn--primary" onClick={onJobs}>
          Go to opportunities
        </button>
      </p>
    </div>
  );
}

function EmptyLibrary({ what, onLibrary }: { what: string; onLibrary: () => void }) {
  return (
    <div className="container jobs">
      <h1>{what}</h1>
      <p className="lib__lead">Your library is empty. Elevé builds the {what.toLowerCase()} only from what you&apos;ve put in it, so import your library or type it in first.</p>
      <p>
        <button className="btn btn--primary" onClick={onLibrary}>
          Go to your library
        </button>
      </p>
    </div>
  );
}

function Waiting({ packet, what }: { packet: Packet; what: string }) {
  return (
    <div className="container jobs" aria-live="polite">
      <h1>{what}</h1>
      <p className="lib__lead">{packet.error ?? `Choosing lines from your library.`}</p>
    </div>
  );
}

/**
 * The editor's key. It changes when another opportunity opens, or when a
 * fresh pick arrives for one the user hasn't changed yet; never when their
 * first change is saved, so the editor keeps its undo history.
 */
function useEditorKey(app: Application | null, saved: boolean, seq: number): string {
  const ref = useRef<{ app: string; seq: number } | null>(null);
  if (app && (!ref.current || ref.current.app !== app.id || (!saved && ref.current.seq !== seq))) ref.current = { app: app.id, seq };
  return ref.current ? `${ref.current.app}:${ref.current.seq}` : "";
}

/** Save the editor's work with the opportunity, on every change. */
function useSave(appId: string) {
  const update = useApplications((s) => s.update);
  return useCallback((fn: (a: Application) => Application) => update(appId, fn), [update, appId]);
}

export function ResumeScreen({ app, packet, active, onDragging, onJobs, onLibrary }: { app: Application | null; packet: Packet; active: boolean; onDragging: (d: boolean) => void; onJobs: () => void; onLibrary: () => void }) {
  const empty = useCareer((s) => isLibraryEmpty(s.library));
  const key = useEditorKey(app, !!app?.draft, packet.seq);
  if (!app) return <NoOpportunity what="Resume" onJobs={onJobs} />;
  if (empty) return <EmptyLibrary what="Resume" onLibrary={onLibrary} />;
  if (!packet.generated) return <Waiting packet={packet} what="Resume" />;
  return <ResumeEditor key={key} app={app} generated={packet.generated} active={active} onDragging={onDragging} />;
}

function ResumeEditor({ app, generated, active, onDragging }: { app: Application; generated: Generated; active: boolean; onDragging: (d: boolean) => void }) {
  const library = useCareer((s) => s.library);
  const save = useSave(app.id);
  const canReview = useCanReview();
  // The draft the editor started from; changes are applied on top of the latest saved one.
  const base = app.draft ?? generated.draft;
  const baseRef = useRef(base);
  baseRef.current = base;
  const initial = useMemo(() => draftToDoc(baseRef.current), []); // eslint-disable-line react-hooks/exhaustive-deps
  const alts = useMemo(() => resumeAlts(base, generated, library), [base, generated, library]);
  const job = useMemo(() => analyze(app), [app.job.posting, app.job.title, app.job.company, app.ignored]); // eslint-disable-line react-hooks/exhaustive-deps

  const onChange = (doc: Doc) => {
    const draft = docToDraft(doc, baseRef.current, generated.alternatives.pool);
    save((a) => ({ ...a, draft }));
  };
  const scan = (doc: Doc): ScanResult => {
    const draft = docToDraft(doc, baseRef.current, generated.alternatives.pool);
    const report = analyzeText(toPlainText(draftToResume(draft, library, app)), app.job.posting, app.job.title);
    save((a) => ({ ...a, scans: { ...a.scans, resume: report.score } }));
    return {
      score: report.score,
      flags: resumeLineFlags(draft, job),
      checks: report.checks.map((c) => ({ label: c.label, status: c.status, detail: c.detail })),
      snapshot: doc,
    };
  };

  return (
    <DocEditor
      id="resume"
      initial={initial}
      alts={alts}
      noun="line"
      what="resume"
      title={app.job.company ? `Your resume for ${app.job.company}` : "Your resume"}
      currentLabel="On your resume now"
      scan={scan}
      movedMessage={(d, g, i, n) => `Moved to ${d.groups[g].org}, line ${i + 1} of ${n}.`}
      renderBody={(d, item) => <ResumeBody doc={d} app={app} draft={base} renderItem={item} />}
      formats={FORMATS}
      onDownload={(format) => {
        const a = latest(app.id) ?? app;
        return exporter().then((x) => x.downloadResumeAs(format, a.draft ?? generated.draft, useCareer.getState().library, a));
      }}
      active={active}
      onDragging={onDragging}
      onChange={onChange}
      review={canReview ? (d) => reviewDoc("resume", app.job.posting, d) : undefined}
    />
  );
}

function ResumeBody({ doc, app, draft, renderItem }: { doc: Doc; app: Application; draft: NonNullable<Application["draft"]>; renderItem: RenderItem }) {
  const library = useCareer((s) => s.library);
  const p = library.profile;
  const contact = [p.location, p.email, p.phone, ...p.links].filter(Boolean);
  const education = draft.credentials.filter((c) => c.include);
  const section = (kind: "role" | "project") =>
    doc.groups.map((g, gi) =>
      g.kind === kind ? (
        <div className="doc__group" key={g.id}>
          <div className="doc__role">
            <strong>{kind === "role" ? g.title : g.org}</strong>
            <span>{g.dates}</span>
          </div>
          {kind === "role" && (
            <div className="doc__org">
              {g.org}
              {g.location ? `, ${g.location}` : ""}
            </div>
          )}
          <BulletList group={gi} empty={g.bullets.length === 0}>
            {g.bullets.map((b) => renderItem(b.id, b.text, true, true))}
          </BulletList>
        </div>
      ) : null,
    );
  return (
    <article className="doc" aria-label="Resume">
      <div className="doc__name">{p.name || "Your name"}</div>
      {draft.headline && <div className="doc__headline">{draft.headline}</div>}
      {contact.length > 0 && (
        <div className="doc__contact">
          {contact.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
      )}
      <section className="doc__section">
        <h2>Summary</h2>
        {renderItem("summary", doc.singles.summary, false, false)}
      </section>
      {doc.groups.some((g) => g.kind === "role") && (
        <section className="doc__section">
          <h2>Experience</h2>
          {section("role")}
        </section>
      )}
      {doc.groups.some((g) => g.kind === "project") && (
        <section className="doc__section">
          <h2>Projects</h2>
          {section("project")}
        </section>
      )}
      <section className="doc__section">
        <h2>Skills</h2>
        {renderItem("skills", doc.singles.skills, false, false)}
      </section>
      {education.length > 0 && (
        <section className="doc__section">
          <h2>Education</h2>
          {education.map((c) => (
            <div className="doc__edu" key={c.id}>
              <span className="doc__strong">{[c.title, c.org].filter(Boolean).join(", ")}</span>
              <span>{c.year}</span>
            </div>
          ))}
        </section>
      )}
      {!app.job.posting && <p className="doc__empty">This opportunity has no posting text.</p>}
    </article>
  );
}

export function LetterScreen({ app, packet, active, onDragging, onJobs, onLibrary }: { app: Application | null; packet: Packet; active: boolean; onDragging: (d: boolean) => void; onJobs: () => void; onLibrary: () => void }) {
  const empty = useCareer((s) => isLibraryEmpty(s.library));
  const key = useEditorKey(app, !!app?.letter, packet.seq);
  if (!app) return <NoOpportunity what="Cover letter" onJobs={onJobs} />;
  if (empty) return <EmptyLibrary what="Cover letter" onLibrary={onLibrary} />;
  if (!packet.generated) return <Waiting packet={packet} what="Cover letter" />;
  return <LetterEditor key={key} app={app} generated={packet.generated} active={active} onDragging={onDragging} />;
}

function LetterEditor({ app, generated, active, onDragging }: { app: Application; generated: Generated; active: boolean; onDragging: (d: boolean) => void }) {
  const library = useCareer((s) => s.library);
  const save = useSave(app.id);
  const canReview = useCanReview();
  const base = app.letter ?? generated.letter;
  const baseRef = useRef(base);
  baseRef.current = base;
  const initial = useMemo(() => letterToDoc(baseRef.current), []); // eslint-disable-line react-hooks/exhaustive-deps
  const alts = useMemo(() => letterAlts(base, generated), [base, generated]);
  const job = useMemo(() => analyze(app), [app.job.posting, app.job.title, app.job.company, app.ignored]); // eslint-disable-line react-hooks/exhaustive-deps

  const onChange = (doc: Doc) => {
    const letter = docToLetter(doc, baseRef.current, generated.alternatives.letter);
    save((a) => ({ ...a, letter }));
  };
  const scan = (doc: Doc): ScanResult => {
    const r = scanLetter(docToLetter(doc, baseRef.current, generated.alternatives.letter), job);
    save((a) => ({ ...a, scans: { ...a.scans, letter: r.score } }));
    return { score: r.score, flags: r.flags, checks: r.checks.map(({ label, status, detail }) => ({ label, status, detail })), snapshot: doc };
  };
  const p = library.profile;

  return (
    <DocEditor
      id="letter"
      initial={initial}
      alts={alts}
      noun="paragraph"
      what="cover letter"
      title={app.job.company ? `Your cover letter for ${app.job.company}` : "Your cover letter"}
      currentLabel="In your letter now"
      plain
      scan={scan}
      movedMessage={(_d, _g, i, n) => `Moved to paragraph ${i + 1} of ${n}.`}
      renderBody={(d, renderItem) => {
        const paras = d.groups[0]?.bullets ?? [];
        return (
          <article className="doc doc--letter" aria-label="Cover letter">
            <div className="doc__name">{p.name || base.name || "Your name"}</div>
            <div className="doc__contact">
              {[p.location, p.email, p.phone].filter(Boolean).map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
            <div className="doc__to">
              {app.job.company && <span>{app.job.company}</span>}
              {app.job.title && <span>Re: {app.job.title}</span>}
            </div>
            <p className="doc__greeting">{base.greeting}</p>
            <div data-drop={0}>{paras.length ? paras.map((x) => renderItem(x.id, x.text, true, false)) : <div className="doc__empty">No paragraphs left. Undo, or add one from your library.</div>}</div>
            <p className="doc__signoff">
              {base.signoff}
              <br />
              {p.name || base.name}
            </p>
          </article>
        );
      }}
      formats={FORMATS}
      onDownload={(format) => {
        const a = latest(app.id) ?? app;
        return exporter().then((x) => x.downloadLetterAs(format, a.letter ?? generated.letter, a.draft ?? generated.draft, useCareer.getState().library, a));
      }}
      active={active}
      onDragging={onDragging}
      onChange={onChange}
      review={canReview ? (d) => reviewDoc("letter", app.job.posting, d) : undefined}
    />
  );
}
