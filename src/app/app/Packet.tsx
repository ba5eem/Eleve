"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Application } from "@/lib/engine/application";
import { isLibraryEmpty } from "@/lib/engine/career";
import type { Generated } from "@/lib/engine/generate";
import { generatePacket } from "@/lib/generate-client";
import { reviewDoc, useCanReview } from "@/app-state/owner";
import { BulletList, DocEditor, type RenderItem } from "@/ui/DocEditor";
import type { Doc } from "@/ui/doc";
import type { DownloadFormat, ScanResult } from "@/ui/scan";
// Downloads load their PDF and Word code on first use.
const exporter = () => import("@/app-state/export");
/** Said when that code can't be loaded: a deploy replaced it while this tab was open, or there's no connection. */
const NOT_LOADED = "Part of Elevé couldn't be loaded, so nothing was downloaded. Reload the page and try again. Your changes are saved.";
import { useApplications, useCareer } from "@/app-state/store";
import { docPage, movedMessage, saveDoc, scanDoc, startDoc, type DocPage } from "@/app-state/documents";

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
  // `for` is the opportunity the pick was made for: one made for another is never shown.
  const [state, setState] = useState<Packet & { for?: string }>({ generated: null, busy: false, error: null, seq: 0 });
  const id = app?.id;
  const posting = app?.job.posting;
  const title = app?.job.title;
  const company = app?.job.company;
  const url = app?.job.url;
  const ignored = app?.ignored;
  useEffect(() => {
    if (!id || !posting) return setState((s) => ({ ...s, for: id, generated: null, busy: false, error: null }));
    let live = true;
    setState((s) => ({ ...s, for: id, generated: s.for === id ? s.generated : null, busy: true, error: null }));
    generatePacket(posting, library, { id, title, company, url, ignored })
      .then((out) => {
        if (live && out) setState((s) => ({ for: id, generated: out.result, busy: false, error: null, seq: s.seq + 1 }));
      })
      .catch(() => live && setState((s) => ({ ...s, for: id, generated: null, busy: false, error: "Elevé couldn't read this posting. Try pasting it again." })));
    return () => {
      live = false;
    };
  }, [id, posting, title, company, url, ignored, library]);
  // Before the effect above has run for a newly opened opportunity, the state is still the last one's.
  return state.for === id ? state : { generated: null, busy: true, error: null, seq: state.seq };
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
  // The document the editor started from; changes are saved on top of the latest saved draft.
  const initial = useMemo(() => startDoc("resume", app, generated), []); // eslint-disable-line react-hooks/exhaustive-deps
  const page = useMemo(() => docPage("resume", app, generated, library), [app, generated, library]);

  const onChange = (doc: Doc) => save((a) => saveDoc("resume", a, generated, doc));
  const scan = (doc: Doc): ScanResult => {
    const { scan: result, app: scanned } = scanDoc("resume", latest(app.id) ?? app, generated, library, doc);
    save((a) => ({ ...a, scans: scanned.scans }));
    return result;
  };

  return (
    <DocEditor
      id="resume"
      initial={initial}
      alts={page.alts}
      noun={page.noun}
      what={page.what}
      title={page.title}
      currentLabel={page.currentLabel}
      scan={scan}
      movedMessage={(d, g, i, n) => movedMessage("resume", d, g, i, n)}
      renderBody={(d, item) => <ResumeBody doc={d} page={page} renderItem={item} />}
      formats={FORMATS}
      onDownload={(format) => exporter().then((x) => x.downloadResumeAs(format, latest(app.id) ?? app, generated, useCareer.getState().library), () => NOT_LOADED)}
      active={active}
      onDragging={onDragging}
      onChange={onChange}
      review={canReview ? (d) => reviewDoc("resume", app.job.posting, d) : undefined}
    />
  );
}

function ResumeBody({ doc, page, renderItem }: { doc: Doc; page: DocPage; renderItem: RenderItem }) {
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
      <div className="doc__name">{page.name}</div>
      {page.headline && <div className="doc__headline">{page.headline}</div>}
      {page.contact.length > 0 && (
        <div className="doc__contact">
          {page.contact.map((c) => (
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
      {page.education.length > 0 && (
        <section className="doc__section">
          <h2>Education</h2>
          {page.education.map((c) => (
            <div className="doc__edu" key={c.id}>
              <span className="doc__strong">{c.text}</span>
              <span>{c.year}</span>
            </div>
          ))}
        </section>
      )}
      {page.noPosting && <p className="doc__empty">This opportunity has no posting text.</p>}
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
  const initial = useMemo(() => startDoc("letter", app, generated), []); // eslint-disable-line react-hooks/exhaustive-deps
  const page = useMemo(() => docPage("letter", app, generated, library), [app, generated, library]);

  const onChange = (doc: Doc) => save((a) => saveDoc("letter", a, generated, doc));
  const scan = (doc: Doc): ScanResult => {
    const { scan: result, app: scanned } = scanDoc("letter", latest(app.id) ?? app, generated, library, doc);
    save((a) => ({ ...a, scans: scanned.scans }));
    return result;
  };

  return (
    <DocEditor
      id="letter"
      initial={initial}
      alts={page.alts}
      noun={page.noun}
      what={page.what}
      title={page.title}
      currentLabel={page.currentLabel}
      plain
      scan={scan}
      movedMessage={(d, g, i, n) => movedMessage("letter", d, g, i, n)}
      renderBody={(d, renderItem) => {
        const paras = d.groups[0]?.bullets ?? [];
        return (
          <article className="doc doc--letter" aria-label="Cover letter">
            <div className="doc__name">{page.name}</div>
            <div className="doc__contact">
              {page.contact.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
            <div className="doc__to">
              {page.to.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            <p className="doc__greeting">{page.greeting}</p>
            <div data-drop={0}>{paras.length ? paras.map((x) => renderItem(x.id, x.text, true, false)) : <div className="doc__empty">No paragraphs left. Undo, or add one from your library.</div>}</div>
            <p className="doc__signoff">
              {page.signoff}
              <br />
              {page.signName}
            </p>
          </article>
        );
      }}
      formats={FORMATS}
      onDownload={(format) => exporter().then((x) => x.downloadLetterAs(format, latest(app.id) ?? app, generated, useCareer.getState().library), () => NOT_LOADED)}
      active={active}
      onDragging={onDragging}
      onChange={onChange}
      review={canReview ? (d) => reviewDoc("letter", app.job.posting, d) : undefined}
    />
  );
}
