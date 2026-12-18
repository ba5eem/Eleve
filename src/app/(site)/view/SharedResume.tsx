"use client";

import { useEffect, useState } from "react";
import type { Resume } from "@/lib/types";
import { decodeResume } from "@/lib/share";
import { useCareer, useReady } from "@/app-state/store";
import { settle } from "@/lib/idb-storage";
import { libraryFromResume } from "@/lib/engine/import";
import { mergeLibraries } from "@/lib/engine/career";
import { contactLine, dateRange } from "@/lib/export/text";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/**
 * A share link from an earlier version of Elevé: the resume travels compressed
 * after the #, which browsers never send to the host. Read-only, with print,
 * downloads and "Add to my library".
 */
export function SharedResume() {
  const setLibrary = useCareer((s) => s.setLibrary);
  const ready = useReady();
  const [state, setState] = useState<{ resume: Resume | null; read: boolean }>({ resume: null, read: false });
  const [busy, setBusy] = useState<"" | "pdf" | "docx">("");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    const read = () => {
      const encoded = new URLSearchParams(window.location.hash.slice(1)).get("r");
      setState({ resume: encoded ? decodeResume(encoded) : null, read: true });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (!state.read) {
    return (
      <main className="container view">
        <p className="view__note">Opening the resume…</p>
      </main>
    );
  }
  if (!state.resume) {
    return (
      <main className="container view">
        <div className="callout view__empty">
          <div>
            <h1>This share link is empty or damaged</h1>
            <p>Ask the person who sent it for a new link, or a PDF.</p>
          </div>
          <a href="/" className="btn">
            About Elevé
          </a>
        </div>
      </main>
    );
  }

  const r = state.resume;
  const download = async (format: "pdf" | "docx") => {
    setBusy(format);
    setProblem("");
    try {
      const { downloadResume } = await import("@/lib/export");
      const { printed } = await downloadResume(r, format);
      if (printed) setProblem(printed);
    } catch (e) {
      console.error(e);
      setProblem("That download didn't work. Try Print instead.");
    } finally {
      setBusy("");
    }
  };
  const addToLibrary = async () => {
    if (!window.confirm("Add this resume's roles, achievements and skills to your career library on this device?")) return;
    setLibrary((lib) => mergeLibraries(lib, libraryFromResume(r, "import")).library);
    await settle();
    location.assign(`${BASE_PATH}/app/#library`);
  };

  return (
    <main className="container view">
      <div className="view__head">
        <div>
          <p className="kicker">Shared resume</p>
          <h1>{r.basics.name || "A shared resume"}</h1>
          <p className="view__note">Sent as a link. The resume is inside the link itself, so it never passed through our server.</p>
        </div>
        <div className="view__actions">
          <button type="button" className="btn btn--primary" disabled={!ready} onClick={addToLibrary}>
            Add to my library
          </button>
          <button type="button" className="btn" disabled={!!busy} onClick={() => download("pdf")}>
            {busy === "pdf" ? "Making the PDF…" : "Download PDF"}
          </button>
          <button type="button" className="btn" disabled={!!busy} onClick={() => download("docx")}>
            {busy === "docx" ? "Making the file…" : "Word"}
          </button>
          <button type="button" className="btn btn--quiet" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </div>
      {problem && (
        <p className="view__problem" role="alert">
          {problem}
        </p>
      )}
      <ResumeDoc resume={r} />
    </main>
  );
}

function ResumeDoc({ resume: r }: { resume: Resume }) {
  const b = r.basics;
  const contact = contactLine(r).split(" | ").filter(Boolean);
  const skills = r.skills.filter((g) => g.items.length);
  const lines = (items: string[]) => items.filter((x) => x.trim());
  return (
    <article className="doc view__doc" aria-label="Resume">
      <h2 className="doc__name">{b.name || "Your Name"}</h2>
      {b.headline && <p className="doc__headline">{b.headline}</p>}
      {contact.length > 0 && (
        <p className="doc__contact">
          {contact.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </p>
      )}
      {b.summary && (
        <section className="doc__section">
          <h3>Summary</h3>
          <p>{b.summary}</p>
        </section>
      )}
      {r.experience.length > 0 && (
        <section className="doc__section">
          <h3>Experience</h3>
          {r.experience.map((e) => (
            <div className="doc__group" key={e.id}>
              <div className="doc__role">
                <strong>{e.role || e.company}</strong>
                <span>{dateRange(e.start, e.end)}</span>
              </div>
              {(e.role ? e.company : "") || e.location ? (
                <div className="doc__org">{[e.role ? e.company : "", e.location].filter(Boolean).join(", ")}</div>
              ) : null}
              <ul className="view__lines">
                {lines(e.bullets).map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {skills.length > 0 && (
        <section className="doc__section">
          <h3>Skills</h3>
          {skills.map((g) => (
            <p key={g.id}>
              {g.name && <strong className="doc__strong">{g.name}: </strong>}
              {g.items.join(", ")}
            </p>
          ))}
        </section>
      )}
      {r.education.length > 0 && (
        <section className="doc__section">
          <h3>Education</h3>
          {r.education.map((e) => (
            <div className="doc__edu" key={e.id}>
              <span className="doc__strong">{[e.degree, e.school].filter(Boolean).join(", ")}</span>
              <span>{e.year}</span>
            </div>
          ))}
        </section>
      )}
      {r.sections
        .filter((s) => lines(s.items).length)
        .map((s) => (
          <section className="doc__section" key={s.id}>
            <h3>{s.title}</h3>
            <ul className="view__lines">
              {lines(s.items).map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </section>
        ))}
    </article>
  );
}
