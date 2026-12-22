"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { appLabel, type Application } from "@/lib/engine/application";
import { isLibraryEmpty } from "@/lib/engine/career";
import { startOpportunity, useApplications, useCareer, useOpen } from "@/app-state/store";
import { useErased } from "@/app-state/erase";
import { FormDialog } from "@/ui/FormDialog";
import { COVERAGE_LABEL, detailsForm, opportunityView, saveDetails, pasteProblem, savedList, type Ask, type Segment } from "@/app-state/opportunity";
import type { Packet } from "./Packet";

/* Opportunities: paste a posting, or open a saved one. Then what Elevé read from it. */

const dayOf = (at: number) => {
  const d = new Date(at);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? "today" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

/** A posting (or part of one) that came from outside: what to put in the paste box, what to say about it, and what came with it. */
export interface Prefill {
  text: string;
  note: string;
  job?: Partial<Application["job"]>;
}

export function JobsScreen({ openId, onOpen, onLibrary, prefill }: { openId: string | null; onOpen: (id: string) => void; onLibrary: () => void; prefill: Prefill | null }) {
  const apps = useApplications((s) => s.apps);
  const empty = useCareer((s) => isLibraryEmpty(s.library));
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  // The link, title and company that came with what's in the box, saved with it.
  const [came, setCame] = useState<Prefill | null>(null);
  // A posting that arrived while the box had text in it. What's typed stays until the person chooses.
  const [waiting, setWaiting] = useState<Prefill | null>(null);
  const textRef = useRef(text);
  textRef.current = text;
  const take = (p: Prefill) => {
    setText(p.text);
    setNote(p.note);
    setCame(p.text ? p : null);
    setWaiting(null);
    document.getElementById("ev-paste")?.focus();
  };
  useEffect(() => {
    if (!prefill) return;
    if (!prefill.text) return setNote(prefill.note);
    if (!textRef.current.trim()) return take(prefill);
    setWaiting(prefill);
    setNote("Another posting arrived. What you'd typed is still here.");
  }, [prefill]);
  const type = (v: string) => {
    setText(v);
    if (!waiting) setNote("");
    // Another posting pasted over it isn't the one the link belongs to.
    if (came && came.text.trim() !== came.job?.url && !v.includes(came.text.trim().split("\n")[0].slice(0, 60))) setCame(null);
  };
  const score = (label: string, n: number | undefined) =>
    n === undefined ? <span className="tag tag--out">{label} not scanned</span> : <span className={`tag ${n >= 90 ? "tag--good" : "tag--in"}`}>{`${label} ${n}`}</span>;
  const sorted = savedList(apps);
  // Remove one, with Undo while the toast shows. Its resume, letter and scores go with it.
  const [removed, setRemoved] = useState<Application | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = window.setTimeout(() => setRemoved(null), 8000);
    return () => window.clearTimeout(t);
  }, [removed]);
  // Erase everything leaves nothing to undo, and nothing in the box.
  const erased = useErased((s) => s.count);
  useEffect(() => {
    if (!erased) return;
    setRemoved(null);
    setText("");
    setNote("");
    setCame(null);
    setWaiting(null);
  }, [erased]);
  const remove = (id: string) => {
    const a = useApplications.getState().apps.find((x) => x.id === id);
    if (!a) return;
    useApplications.getState().remove(id);
    if (useOpen.getState().id === id) useOpen.getState().open(null);
    setRemoved(a);
  };
  const undo = () => {
    if (!removed) return;
    useApplications.getState().add(removed);
    setRemoved(null);
  };
  return (
    <div className="container jobs">
      <h1>Opportunities</h1>
      {empty && (
        <p className="lib__lead">
          Your library is empty, so there&apos;s nothing to build a resume from yet.{" "}
          <a
            href="#library"
            onClick={(e) => {
              e.preventDefault();
              onLibrary();
            }}
          >
            Add your experience
          </a>{" "}
          first, or paste a posting now and come back to it.
        </p>
      )}
      <form
        className="paste"
        onSubmit={(e) => {
          e.preventDefault();
          const problem = pasteProblem(text);
          if (problem) return setNote(problem);
          setText("");
          setNote("");
          setCame(null);
          setWaiting(null);
          onOpen(startOpportunity(text.trim(), came?.job));
        }}
      >
        <label htmlFor="ev-paste">Paste a job posting</label>
        <textarea id="ev-paste" value={text} rows={5} placeholder="The whole posting: title, company, what they're looking for." onChange={(e) => type(e.target.value)} />
        <div className="paste__foot">
          <p role="status">{note || "Or press Open in Elevé on a posting in Borderless."}</p>
          {waiting && (
            <button className="btn" type="button" onClick={() => take(waiting)}>
              Use the new one
            </button>
          )}
          <button className="btn btn--primary" type="submit">
            Read posting
          </button>
        </div>
      </form>
      {sorted.length > 0 && (
        <>
          <h2 className="jobs__label">Saved</h2>
          <ul className="jobs__list">
            {sorted.map((a) => (
              <li key={a.id} className="jobs__item">
                <button className="job" aria-current={a.id === openId ? "true" : undefined} onClick={() => onOpen(a.id)}>
                  <span className="job__title">{a.title}</span>
                  <span className="job__company">{a.company || "Company not found in the posting"}</span>
                  <span className="job__meta">
                    <span>
                      {a.source}, {dayOf(a.createdAt)}
                    </span>
                    {score("Resume", a.resume ?? undefined)}
                    {score("Letter", a.letter ?? undefined)}
                  </span>
                </button>
                <button type="button" className="btn btn--quiet jobs__remove" aria-label={`Remove ${a.title}${a.company ? ` at ${a.company}` : ""}`} onClick={() => remove(a.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {removed && (
        <div className="toast" role="status">
          <span>{`Removed ${removed.job.title || appLabel(removed)}, with its resume and letter.`}</span>
          <button className="btn" onClick={undo}>
            Undo
          </button>
        </div>
      )}
    </div>
  );
}

function Highlight({ text }: { text: Segment[] }) {
  return (
    <>
      {text.map((p, i) =>
        p.term ? (
          <span key={i} className="term">
            {p.text}
          </span>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

export function OpportunityScreen({ app, packet, onContinue, onBack, onLibrary }: { app: Application | null; packet: Packet; onContinue: () => void; onBack: () => void; onLibrary: () => void }) {
  const empty = useCareer((s) => isLibraryEmpty(s.library));
  const [editing, setEditing] = useState(false);
  const g = packet.generated;
  const view = useMemo(() => (app ? opportunityView(app, g) : null), [app?.job.posting, app?.job.title, app?.job.company, app?.job.url, app?.ignored, g]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = (
    <a
      className="back"
      href="#"
      onClick={(e) => {
        e.preventDefault();
        onBack();
      }}
    >
      All opportunities
    </a>
  );
  if (!app || !view)
    return (
      <div className="container jobs">
        {back}
        <h1>No opportunity open</h1>
        <p className="lib__lead">Paste a posting, or open a saved one.</p>
      </div>
    );
  const ready = view.ready;
  const list = (rs: Ask[]) => (
    <ul className="reqs">
      {rs.map((r) => (
        <li key={r.id}>
          <span>
            <Highlight text={r.text} />
          </span>
          <span className={r.coverage === "covered" ? "tag tag--in" : "tag tag--out"}>{COVERAGE_LABEL[r.coverage]}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="container opp">
      <article className="opp__main">
        {back}
        {view.company && <p className="opp__company">{view.company}</p>}
        <h1>{view.title}</h1>
        <p className="opp__link">
          {view.url && (
            <a href={view.url} target="_blank" rel="noopener noreferrer">
              The original posting
            </a>
          )}
          <button type="button" className="btn btn--quiet" onClick={() => setEditing(true)}>
            Edit the details
          </button>
        </p>
        {view.doing.length > 0 && (
          <section>
            <h2>What you&apos;ll do</h2>
            <ul className="list-dot">
              {view.doing.map((d) => (
                <li key={d.id}>
                  <Highlight text={d.text} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {view.required.length > 0 && (
          <section>
            <h2>What they&apos;re looking for</h2>
            {list(view.required)}
          </section>
        )}
        {view.preferred.length > 0 && (
          <section>
            <h2>Nice to have</h2>
            {list(view.preferred)}
          </section>
        )}
        {ready?.noRequirements && <p className="lib__lead">Elevé didn&apos;t find a list of requirements in this posting. The resume is built from its keywords instead.</p>}
        <details className="opp__posting">
          <summary>The posting as pasted</summary>
          <p className="opp__lead">
            {view.posting}
          </p>
        </details>
      </article>
      <aside className="read" aria-label="What Elevé found" aria-busy={packet.busy}>
        {empty ? (
          <>
            <h2>Your library is empty</h2>
            <p>Elevé builds the resume only from what&apos;s in your library, so add your experience first. Nothing is invented.</p>
            <div style={{ marginTop: "var(--space-lg)" }}>
              <button className="btn btn--primary btn--lg btn--block" onClick={onLibrary}>
                Add your experience
              </button>
            </div>
          </>
        ) : !ready ? (
          <>
            <h2>Reading the posting</h2>
            <p>{packet.error ?? "Choosing lines from your library."}</p>
          </>
        ) : (
          <>
            <h2>Your resume is ready</h2>
            <p className="read__figure num">
              {ready.covered} <span>of {ready.asks} asks backed by your library</span>
            </p>
            <ul className="read__rows">
              <li>
                <span>Backed by your experience</span>
                <span className="num">{ready.covered}</span>
              </li>
              <li>
                <span>Partly backed</span>
                <span className="num">{ready.partly}</span>
              </li>
              <li>
                <span>Not in your library</span>
                <span className="num">{ready.gap}</span>
              </li>
            </ul>
            <p>
              Elevé chose {ready.lines} {ready.lines === 1 ? "line" : "lines"} from your library and put the closest matches first. Nothing was invented.
            </p>
            <div style={{ marginTop: "var(--space-lg)" }}>
              <button className="btn btn--primary btn--lg btn--block" onClick={onContinue}>
                View your resume
              </button>
            </div>
          </>
        )}
      </aside>
      {editing && (
        <FormDialog
          {...detailsForm(app)}
          onClose={() => setEditing(false)}
          onSubmit={(values) => {
            const now = useApplications.getState().apps.find((a) => a.id === app.id) ?? app;
            const r = saveDetails(now, values);
            if (!r.ok) return r.problem;
            useApplications.getState().update(app.id, () => r.app);
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
