"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { analyze, appLabel, type Application } from "@/lib/engine/application";
import { isLibraryEmpty } from "@/lib/engine/career";
import type { RequirementScore } from "@/lib/engine/score";
import { startOpportunity, useApplications, useCareer, useOpen } from "@/app-state/store";
import type { Packet } from "./Packet";

/* Opportunities: paste a posting, or open a saved one. Then what Elevé read from it. */

const sourceOf = (a: Application) => {
  try {
    return a.job.url ? new URL(a.job.url).hostname.replace(/^www\./, "") : "Pasted";
  } catch {
    return "Pasted";
  }
};
const dayOf = (at: number) => {
  const d = new Date(at);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? "today" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export function JobsScreen({ openId, onOpen, onLibrary, prefill }: { openId: string | null; onOpen: (id: string) => void; onLibrary: () => void; prefill: string | null }) {
  const apps = useApplications((s) => s.apps);
  const empty = useCareer((s) => isLibraryEmpty(s.library));
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  // A Borderless link that came without the posting's text: start the paste box with what it had.
  useEffect(() => {
    if (prefill == null) return;
    setText(prefill);
    setNote("Borderless sent the title but not the posting. Paste the posting's text under it to continue.");
    document.getElementById("ev-paste")?.focus();
  }, [prefill]);
  const score = (label: string, n: number | undefined) =>
    n === undefined ? <span className="tag tag--out">{label} not scanned</span> : <span className={`tag ${n >= 90 ? "tag--good" : "tag--in"}`}>{`${label} ${n}`}</span>;
  const sorted = [...apps].sort((a, b) => b.updatedAt - a.updatedAt);
  // Remove one, with Undo while the toast shows. Its resume, letter and scores go with it.
  const [removed, setRemoved] = useState<Application | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = window.setTimeout(() => setRemoved(null), 8000);
    return () => window.clearTimeout(t);
  }, [removed]);
  const remove = (a: Application) => {
    useApplications.getState().remove(a.id);
    if (useOpen.getState().id === a.id) useOpen.getState().open(null);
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
          const posting = text.trim();
          if (posting.length < 40) return setNote(posting ? "That's too short to be a posting. Paste the whole thing." : "Paste a posting first.");
          setText("");
          onOpen(startOpportunity(posting));
        }}
      >
        <label htmlFor="ev-paste">Paste a job posting</label>
        <textarea id="ev-paste" value={text} rows={5} placeholder="The whole posting: title, company, what they're looking for." onChange={(e) => (setText(e.target.value), setNote(""))} />
        <div className="paste__foot">
          <p role="status">{note || "Or press Open in Elevé on a posting in Borderless."}</p>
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
                  <span className="job__title">{a.job.title || appLabel(a)}</span>
                  <span className="job__company">{a.job.company || "Company not found in the posting"}</span>
                  <span className="job__meta">
                    <span>
                      {sourceOf(a)}, {dayOf(a.createdAt)}
                    </span>
                    {score("Resume", a.scans?.resume)}
                    {score("Letter", a.scans?.letter)}
                  </span>
                </button>
                <button type="button" className="btn btn--quiet jobs__remove" aria-label={`Remove ${a.job.title || appLabel(a)}${a.job.company ? ` at ${a.job.company}` : ""}`} onClick={() => remove(a)}>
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

type Coverage = "covered" | "partly" | "gap";
const COVERAGE: Record<Coverage, { label: string; cls: string }> = {
  covered: { label: "In your library", cls: "tag tag--in" },
  partly: { label: "Partly", cls: "tag tag--out" },
  gap: { label: "Not in your library", cls: "tag tag--out" },
};
const coverageOf = (r: RequirementScore): Coverage => (r.status === "shown" ? "covered" : r.status === "missing" ? "gap" : "partly");

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const re = useMemo(() => (terms.length ? new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})`, "gi") : null), [terms]);
  if (!re) return <>{text}</>;
  const lower = new Set(terms.map((t) => t.toLowerCase()));
  return (
    <>
      {text.split(re).map((p, i) =>
        lower.has(p.toLowerCase()) ? (
          <span key={i} className="term">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

export function OpportunityScreen({ app, packet, onContinue, onBack, onLibrary }: { app: Application | null; packet: Packet; onContinue: () => void; onBack: () => void; onLibrary: () => void }) {
  const empty = useCareer((s) => isLibraryEmpty(s.library));
  const job = useMemo(() => (app ? analyze(app) : null), [app?.job.posting, app?.job.title, app?.job.company, app?.ignored]); // eslint-disable-line react-hooks/exhaustive-deps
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
  if (!app || !job)
    return (
      <div className="container jobs">
        {back}
        <h1>No opportunity open</h1>
        <p className="lib__lead">Paste a posting, or open a saved one.</p>
      </div>
    );
  const g = packet.generated;
  const reqs = g?.score.requirements ?? [];
  const terms = [...job.requiredSkills, ...job.preferredSkills];
  const asks = reqs.filter((r) => r.kind !== "responsibility");
  const doing = reqs.filter((r) => r.kind === "responsibility");
  const n = (c: Coverage) => asks.filter((r) => coverageOf(r) === c).length;
  const lines = g ? [...g.draft.roles, ...g.draft.projects].filter((o) => o.include).reduce((k, o) => k + o.bullets.length, 0) : 0;
  const list = (rs: RequirementScore[]) => (
    <ul className="reqs">
      {rs.map((r) => (
        <li key={r.id}>
          <span>
            <Highlight text={r.text} terms={terms} />
          </span>
          <span className={COVERAGE[coverageOf(r)].cls}>{COVERAGE[coverageOf(r)].label}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="container opp">
      <article className="opp__main">
        {back}
        {job.company && <p className="opp__company">{job.company}</p>}
        <h1>{job.title || "Untitled posting"}</h1>
        {app.job.url && (
          <p className="opp__link">
            <a href={app.job.url} target="_blank" rel="noopener noreferrer">
              The original posting
            </a>
          </p>
        )}
        {doing.length > 0 && (
          <section>
            <h2>What you&apos;ll do</h2>
            <ul className="list-dot">
              {doing.map((d) => (
                <li key={d.id}>
                  <Highlight text={d.text} terms={terms} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {asks.some((r) => r.kind === "required") && (
          <section>
            <h2>What they&apos;re looking for</h2>
            {list(asks.filter((r) => r.kind === "required"))}
          </section>
        )}
        {asks.some((r) => r.kind === "preferred") && (
          <section>
            <h2>Nice to have</h2>
            {list(asks.filter((r) => r.kind === "preferred"))}
          </section>
        )}
        {!reqs.length && g && <p className="lib__lead">Elevé didn&apos;t find a list of requirements in this posting. The resume is built from its keywords instead.</p>}
        <details className="opp__posting">
          <summary>The posting as pasted</summary>
          <p className="opp__lead">
            {app.job.posting}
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
        ) : !g ? (
          <>
            <h2>Reading the posting</h2>
            <p>{packet.error ?? "Choosing lines from your library."}</p>
          </>
        ) : (
          <>
            <h2>Your resume is ready</h2>
            <p className="read__figure num">
              {n("covered")} <span>of {asks.length} asks backed by your library</span>
            </p>
            <ul className="read__rows">
              <li>
                <span>Backed by your experience</span>
                <span className="num">{n("covered")}</span>
              </li>
              <li>
                <span>Partly backed</span>
                <span className="num">{n("partly")}</span>
              </li>
              <li>
                <span>Not in your library</span>
                <span className="num">{n("gap")}</span>
              </li>
            </ul>
            <p>
              Elevé chose {lines} {lines === 1 ? "line" : "lines"} from your library and put the closest matches first. Nothing was invented.
            </p>
            <div style={{ marginTop: "var(--space-lg)" }}>
              <button className="btn btn--primary btn--lg btn--block" onClick={onContinue}>
                View your resume
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
