"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useApplications, useCareer, useReady } from "@/lib/store";
import { allAchievements, type CareerLibrary } from "@/lib/engine/career";
import { useSession } from "@/lib/state/session";
import { createApplication, draftToResume, freezePacket, setStatus, type AppStatus, type Application } from "@/lib/engine/application";
import { addHeadline, addSummary, addWording } from "@/lib/engine/library-ops";
import { pushUndo, type PacketEdits, type Undoable } from "@/lib/engine/edit";
import { letterText, type Generated, type LetterBlock } from "@/lib/engine/generate";
import { parseJob, type JobProfile } from "@/lib/engine/job";
import { explainChange, scoreResume, WEIGHTS, type RequirementScore, type ScoreBreakdown, type ScoreChange } from "@/lib/engine/score";
import { generatePacket } from "@/lib/generate-client";
import { downloadResume, exportBlob, fileName, PdfNeedsPrintError, saveBlob } from "@/lib/export";
import { letterDocxBlob, letterFileName, letterParagraphs, letterPdfBlob } from "@/lib/export/letter";
import { toPlainText } from "@/lib/export/text";
import type { Resume } from "@/lib/types";
import { ResumePreview } from "@/components/ResumePreview";
import { StatusSelect, timeAgo } from "@/components/app/bits";
import { toast } from "@/components/ui";
import { STAGES, StageSwatch, type StageId } from "./stages";
import { ResumeEditor } from "./ResumeEditor";
import { LetterEditor } from "./LetterEditor";
import { HistoryTile } from "./HistoryTile";

/** Everything the packet screen shows, whether freshly generated or frozen when sent. */
interface View {
  job: JobProfile;
  resume: Resume;
  letter: string;
  score: ScoreBreakdown;
  matched: Generated["matched"] | null;
  seniority: Generated["seniority"] | null;
  generated: Generated | null;
  /** The editable draft and letter; null for a frozen packet. */
  edits: PacketEdits | null;
}

type Via = "copy" | "pdf" | "docx" | "email" | "share";

const LANES: { id: string; label: string; hint: string; test: (r: RequirementScore) => boolean; tone: string }[] = [
  { id: "shown", label: "Shown", hint: "Backed by a line on the resume", test: (r) => r.status === "shown", tone: "bg-good" },
  { id: "partly", label: "Partly", hint: "Listed or related, not yet shown in a line", test: (r) => r.status === "listed" || r.status === "related", tone: "bg-tangerine" },
  { id: "missing", label: "Missing", hint: "Nothing in your library backs it", test: (r) => r.status === "missing", tone: "bg-bad" },
];

const SOURCE_LABEL: Record<LetterBlock["source"], string> = {
  library: "Your paragraph",
  resume: "From a resume line",
  template: "Fixed wording, your facts",
};

export function Packet() {
  const id = useSearchParams().get("id");
  // A fresh component per application, so edits and undo never carry over to another one.
  return <PacketFor key={id ?? "session"} id={id} />;
}

function PacketFor({ id }: { id: string | null }) {
  const ready = useReady();
  const router = useRouter();
  const apps = useApplications((s) => s.apps);
  const add = useApplications((s) => s.add);
  const update = useApplications((s) => s.update);
  const library = useCareer((s) => s.library);
  const setLibrary = useCareer((s) => s.setLibrary);
  const session = useSession();
  const app = id ? apps.find((a) => a.id === id) : undefined;

  const [generated, setGenerated] = useState<Generated | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<StageId>("resume");
  const [offer, setOffer] = useState<Via | null>(null);
  const [busy, setBusy] = useState<Via | null>(null);
  const [appEdits, setAppEdits] = useState<PacketEdits | null>(null);
  const [undo, setUndo] = useState<Undoable<PacketEdits>[]>([]);
  const [change, setChange] = useState<(ScoreChange & { label: string; n: number }) | null>(null);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  // The stages are a column on wide screens and a scrolling row on narrow ones.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const posting = app ? app.job.posting : session.posting;
  const frozen = app?.sent ?? null;

  // A fresh packet (no id, or a saved application that was never sent) is generated; a sent one is shown as sent.
  const options = useMemo(
    () =>
      app
        ? { id: app.id, title: app.job.title || undefined, company: app.job.company || undefined, url: app.job.url || undefined, ignored: app.ignored }
        : { url: session.url || undefined, title: session.title || undefined, company: session.company || undefined },
    [app, session.url, session.title, session.company],
  );
  useEffect(() => {
    if (!ready) return;
    if (id && !app) return;
    if (!id && !posting.trim()) {
      router.replace("/app/");
      return;
    }
    if (frozen) return;
    let live = true;
    generatePacket(posting, library, options)
      .then((o) => live && o && setGenerated(o.result))
      .catch((e) => {
        console.error(e);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [ready, id, app, frozen, posting, library, options, router]);

  // Edits live with the tab for a new packet, and on the application for a saved, unsent one.
  const edits: PacketEdits | null = useMemo(() => {
    if (frozen || !generated) return null;
    if (app) return appEdits ?? { draft: app.draft ?? generated.draft, letter: app.letter ?? generated.letter };
    return session.edits ?? { draft: generated.draft, letter: generated.letter };
  }, [frozen, generated, app, appEdits, session.edits]);

  const build = useMemo(() => {
    if (!generated) return null;
    const meta = { id: generated.resume.id, job: { title: generated.job.title, company: generated.job.company, url: generated.resume.job?.url ?? "", posting }, createdAt: generated.resume.createdAt, updatedAt: generated.resume.updatedAt };
    return (e: PacketEdits) => {
      const resume = draftToResume(e.draft, library, meta);
      return { resume, score: scoreResume(resume, generated.job), letter: letterText(e.letter) };
    };
  }, [generated, library, posting]);

  const view: View | null = useMemo(() => {
    if (frozen && app) {
      const parsed = parseJob(app.job.posting, app.ignored);
      // The user's corrections to the title and company still apply once the packet is frozen.
      const job = { ...parsed, title: app.job.title || parsed.title, company: app.job.company || parsed.company };
      return { job, resume: frozen.resume, letter: frozen.letter, score: scoreResume(frozen.resume, job), matched: null, seniority: null, generated: null, edits: null };
    }
    if (!generated || !edits || !build) return null;
    return { job: generated.job, ...build(edits), matched: generated.matched, seniority: generated.seniority, generated, edits };
  }, [frozen, app, generated, edits, build]);

  const store = (next: PacketEdits) => {
    if (app) {
      setAppEdits(next);
      update(app.id, (a) => ({ ...a, draft: next.draft, letter: next.letter }));
    } else session.setEdits(next);
  };

  /** Apply an edit: remember the old state for undo and say how the score moved. */
  const commit = (next: PacketEdits, label: string) => {
    if (!view?.edits || !build) return;
    const after = build(next).score;
    setUndo((u) => pushUndo(u, view.edits!, label));
    setChange((c) => ({ ...explainChange(view.score, after), label, n: (c?.n ?? 0) + 1 }));
    store(next);
  };

  const undoLast = () => {
    const last = undo[undo.length - 1];
    if (!last || !view?.edits || !build) return;
    setUndo(undo.slice(0, -1));
    setChange((c) => ({ ...explainChange(view.score, build(last.value).score), label: `Undid: ${last.label}`, n: (c?.n ?? 0) + 1 }));
    store(last.value);
  };

  const reset = () => {
    if (!generated || !view?.edits) return;
    commit({ draft: generated.draft, letter: generated.letter }, "Started over from your library");
  };

  // Ctrl/Cmd+Z undoes, except while typing in a field.
  const undoRef = useRef(undoLast);
  undoRef.current = undoLast;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.key === "z" || e.key === "Z") || !(e.metaKey || e.ctrlKey) || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      undoRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!ready || (!view && !failed && !(id && !app))) {
    return <p className="py-20 text-center text-sm text-muted">Building your packet…</p>;
  }
  if (id && !app) {
    return (
      <div className="tile mx-auto max-w-lg bg-sand p-8 text-center">
        <h1 className="display text-3xl">That application isn&apos;t here</h1>
        <p className="mt-2 text-sm text-muted">It may have been deleted, or saved in another browser. Everything lives only on the device it was made on.</p>
        <Link href="/app/" className="btn btn-primary mt-5">
          Paste a job
        </Link>
      </div>
    );
  }
  if (failed || !view) {
    return (
      <div className="tile mx-auto max-w-lg bg-sand p-8 text-center" role="alert">
        <h1 className="display text-3xl">Couldn&apos;t build this packet</h1>
        <p className="mt-2 text-sm text-muted">Something went wrong reading the posting. Go back and paste it again.</p>
        <Link href="/app/" className="btn btn-primary mt-5">
          Back to paste
        </Link>
      </div>
    );
  }

  const title = view.job.title || "Untitled role";
  const company = view.job.company;
  const url = app ? app.job.url : session.url;

  /** Save as a new application, or freeze the sent packet onto the existing unsent one. */
  const save = (status: AppStatus, via: Via) => {
    const packet = { via, resume: view.resume, letter: view.letter, alignment: view.score.alignment, readiness: view.score.readiness };
    if (app) {
      update(app.id, (a) => setStatus(freezePacket({ ...a, draft: view.edits?.draft ?? a.draft }, packet), status));
      toast(status === "applied" ? "Saved as applied." : "Saved. It's in Applications.");
      setOffer(null);
      return;
    }
    let next: Application = createApplication(posting);
    next = {
      ...next,
      job: { ...next.job, title: view.job.title, company: view.job.company, url },
      draft: view.edits?.draft ?? null,
      step: "review",
      furthest: "review",
      baseline: { alignment: view.score.alignment, readiness: view.score.readiness },
      statusLog: [{ status: "saved", at: next.createdAt }],
    };
    next = setStatus(freezePacket(next, packet), status);
    add(next);
    session.markSaved(next.id);
    setOffer(null);
    toast(status === "applied" ? "Saved as applied." : "Saved. It's in Applications.");
    router.replace(`/packet/?id=${next.id}`);
  };

  const done = (via: Via) => {
    if (!frozen) setOffer(via);
  };

  const run = async (via: Via, fn: () => Promise<boolean | void>) => {
    if (busy) return;
    setBusy(via);
    try {
      const ok = await fn();
      if (ok !== false) done(via);
    } catch (e) {
      console.error(e);
      toast("That didn't work. Try again, or use another option.");
    } finally {
      setBusy(null);
    }
  };

  const copy = (what: "resume" | "letter") =>
    run("copy", async () => {
      try {
        await navigator.clipboard.writeText(what === "resume" ? toPlainText(view.resume) : view.letter);
        toast(what === "resume" ? "Resume copied as plain text." : "Letter copied.");
      } catch {
        toast("Your browser blocked clipboard access.");
        return false;
      }
    });

  const pdf = () =>
    run("pdf", async () => {
      const { printed } = await downloadResume(view.resume, "pdf");
      let letterAsWord = !!printed;
      if (!printed) {
        try {
          saveBlob(await letterPdfBlob(view.letter, view.resume), letterFileName(view.resume, "pdf"));
        } catch (e) {
          if (!(e instanceof PdfNeedsPrintError)) throw e;
          letterAsWord = true;
        }
      }
      // A letter the PDF maker can't draw goes out as a Word file, which keeps every character.
      if (letterAsWord) saveBlob(await letterDocxBlob(view.letter, view.resume), letterFileName(view.resume, "docx"));
      if (printed || letterAsWord) {
        toast(printed ? `${printed} The letter was saved as a Word file.` : "Your letter uses characters the PDF maker can't draw, so it was saved as a Word file.");
        return false;
      }
    });

  const word = () =>
    run("docx", async () => {
      await downloadResume(view.resume, "docx");
      saveBlob(await letterDocxBlob(view.letter, view.resume), letterFileName(view.resume, "docx"));
    });

  const email = () =>
    run("email", async () => {
      const subject = `Application: ${title}`;
      window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(view.letter)}`;
    });

  const share = () =>
    run("share", async () => {
      if (!navigator.share) {
        toast("This browser can't share. Use PDF or Email instead.");
        return false;
      }
      try {
        let files: File[] = [];
        try {
          files = [
            new File([await exportBlob(view.resume, "pdf")], fileName(view.resume, "pdf"), { type: "application/pdf" }),
            new File([await letterPdfBlob(view.letter, view.resume)], letterFileName(view.resume, "pdf"), { type: "application/pdf" }),
          ];
        } catch (e) {
          if (!(e instanceof PdfNeedsPrintError)) throw e;
        }
        if (files.length && navigator.canShare?.({ files })) await navigator.share({ files, title: `${title} application` });
        else await navigator.share({ title: `${title} application`, text: `${view.letter}\n\n---\n\n${toPlainText(view.resume)}` });
      } catch (e) {
        if ((e as Error).name === "AbortError") return false;
        throw e;
      }
    });

  const actions = { copy, pdf, word, email, share, busy };
  const idx = STAGES.findIndex((s) => s.id === stage);

  return (
    <div className="tint-rise">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="label-quiet">{frozen ? `${app?.status === "saved" ? "Saved" : "Sent"} ${timeAgo(frozen.at)} · frozen as it left` : "Your packet"}</p>
          <h1 className="display mt-1 text-[34px] leading-none break-words sm:text-[48px]">
            {title}
            {company && <span className="text-muted"> at {company}</span>}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {app && <StatusSelect value={app.status} onChange={(s) => update(app.id, (a) => setStatus(a, s))} />}
          <Link href="/app/" className="btn btn-sm" onClick={() => session.clear()}>
            New job
          </Link>
        </div>
      </header>

      {offer && (
        <SaveOffer
          via={offer}
          existing={!!app}
          onSave={(s) => save(s, offer)}
          onDismiss={() => setOffer(null)}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_320px] xl:grid-cols-[240px_minmax(0,1fr)_340px]">
        <nav aria-label="Packet stages" className="min-w-0">
          <div role="tablist" aria-orientation={wide ? "vertical" : "horizontal"} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:relative lg:flex-col lg:gap-3 lg:overflow-visible lg:pl-8">
            <span aria-hidden className="absolute top-6 bottom-6 left-[11px] hidden w-[3px] rounded bg-fg lg:block" />
            {STAGES.map((s) => {
              const on = s.id === stage;
              return (
                <button
                  key={s.id}
                  role="tab"
                  id={`tab-${s.id}`}
                  aria-selected={on}
                  aria-controls="stage-panel"
                  tabIndex={on ? 0 : -1}
                  onClick={() => setStage(s.id)}
                  onKeyDown={(e) => {
                    // Tabs pattern: arrows move between stages, Home and End jump to the ends.
                    const i = STAGES.findIndex((x) => x.id === s.id);
                    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: STAGES.length - 1 }[e.key];
                    if (to == null) return;
                    e.preventDefault();
                    const next = STAGES[(to + STAGES.length) % STAGES.length];
                    setStage(next.id);
                    document.getElementById(`tab-${next.id}`)?.focus();
                  }}
                  className={`relative flex min-h-11 shrink-0 items-center gap-2.5 rounded-[14px] px-3.5 py-2 text-left text-sm font-semibold transition lg:min-h-14 lg:rounded-[16px] lg:px-4 ${on ? `${s.tone} text-fg` : "bg-wash text-muted hover:text-fg"}`}
                >
                  <StageSwatch stage={s} className="absolute top-1/2 -left-[28px] hidden h-[16px] w-[16px] -translate-y-1/2 lg:block" />
                  <span className="display text-[17px] lg:text-[22px]">{s.n}</span>
                  {s.label}
                </button>
              );
            })}
          </div>
        </nav>

        <section key={stage} id="stage-panel" role="tabpanel" aria-labelledby={`tab-${stage}`} className={`tile tint-fade min-w-0 p-4 sm:p-6 lg:p-8 ${STAGES[idx].tone}`}>
          {stage === "posting" && <PostingStage view={view} posting={posting} url={url} />}
          {stage === "match" && <MatchStage view={view} />}
          {(stage === "resume" || stage === "letter") && view.edits && (
            <EditBar canUndo={undo.length > 0} undoLabel={undo[undo.length - 1]?.label} onUndo={undoLast} onReset={reset} mode={stage === "resume" ? mode : null} onMode={setMode} />
          )}
          {stage === "resume" &&
            (view.edits && view.generated && mode === "edit" ? (
              <ResumeEditor
                draft={view.edits.draft}
                resume={view.resume}
                pool={view.generated.alternatives.pool}
                headlines={view.generated.alternatives.headlines}
                summaries={view.generated.alternatives.summaries}
                onChange={(draft, label) => commit({ ...view.edits!, draft }, label)}
                onKeep={(what, text) => {
                  const keep = (l: CareerLibrary) => (what.kind === "line" ? addWording(l, what.sourceId, text, app?.id ?? "") : what.kind === "headline" ? addHeadline(l, text, view.job.title) : addSummary(l, text, view.job.title));
                  // Only say it was kept when it was: a near-identical wording is already there otherwise.
                  const size = (l: CareerLibrary) => l.headlines.length + l.summaries.length + allAchievements(l).reduce((n, x) => n + x.achievement.variants.length, 0);
                  const before = useCareer.getState().library;
                  const added = size(keep(before)) > size(before);
                  if (added) setLibrary(keep);
                  const where = what.kind === "line" ? "as another wording of that line" : `in your ${what.kind === "headline" ? "headlines" : "summaries"}`;
                  toast(added ? (what.kind === "line" ? "Kept in your library as another wording of that line." : `Added to your ${what.kind === "headline" ? "headlines" : "summaries"}.`) : `A wording much like this one is already in your library ${where}, so nothing was added.`);
                }}
              />
            ) : (
              <div className="-mx-2 overflow-x-auto sm:mx-0">
                <ResumePreview resume={view.resume} embedded />
              </div>
            ))}
          {stage === "letter" &&
            (view.edits && view.generated ? (
              <div>
                <h2 className="display text-[30px]">Cover letter</h2>
                <p className="mt-1 mb-5 text-sm text-muted">Tap a paragraph to swap in another of yours, reword, move or remove it. Labels show where each came from; they aren&apos;t in the files.</p>
                <LetterEditor letter={view.edits.letter} alternatives={view.generated.alternatives.letter} job={view.job} onChange={(letter, label) => commit({ ...view.edits!, letter }, label)} />
              </div>
            ) : (
              <LetterStage view={view} />
            ))}
          {stage === "send" && <SendStage {...actions} frozen={!!frozen} />}
          <div className="mt-6 flex justify-between gap-2">
            {idx > 0 ? (
              <button className="btn btn-sm" onClick={() => setStage(STAGES[idx - 1].id)}>
                Back: {STAGES[idx - 1].label}
              </button>
            ) : (
              <span />
            )}
            {idx < STAGES.length - 1 && (
              <button className="btn btn-primary btn-sm" onClick={() => setStage(STAGES[idx + 1].id)}>
                Next: {STAGES[idx + 1].label}
              </button>
            )}
          </div>
        </section>

        <aside className="flex min-w-0 flex-col gap-4" aria-label="Fit and send">
          <button onClick={() => setStage("match")} className="tile bg-st-match p-5 text-left transition hover:brightness-[0.98]">
            <span className="label-quiet">Fit for this job</span>
            <span className="mt-1 flex items-baseline gap-3">
              <span className="display text-[64px] leading-none tabular-nums">{view.score.alignment}</span>
              {change && change.alignment !== 0 && (
                <span key={change.n} className={`tint-pop rounded-full px-2 py-0.5 text-sm font-semibold tabular-nums ${change.alignment > 0 ? "bg-good text-bg" : "bg-bad text-bg"}`}>
                  {change.alignment > 0 ? `+${change.alignment}` : change.alignment}
                </span>
              )}
            </span>
            <span className="mt-1 block text-[13px] text-muted">
              {Math.round(WEIGHTS.coverage * 100) / 100} × coverage {view.score.coverage} + {Math.round(WEIGHTS.keywords * 100) / 100} × keywords {view.score.keywords}
            </span>
            <span className="mt-3 flex gap-1" aria-hidden>
              {LANES.map((l) => {
                const n = view.score.requirements.filter(l.test).length;
                return n ? <span key={l.id} className={`h-2 rounded ${l.tone}`} style={{ flex: n }} /> : null;
              })}
            </span>
            <span className="mt-2 block text-[13px]">
              {LANES.map((l) => `${view.score.requirements.filter(l.test).length} ${l.label.toLowerCase()}`).join(" · ")}
            </span>
          </button>
          <p aria-live="polite" className={change ? "tile bg-wash px-5 py-3 text-[13px]" : "sr-only"}>
            {change && (
              <>
                <span className="font-semibold">{change.label}.</span>{" "}
                {change.alignment === 0 && change.readiness === 0 ? "Fit unchanged." : `Fit ${change.alignment >= 0 ? "+" : ""}${change.alignment}, shape ${change.readiness >= 0 ? "+" : ""}${change.readiness}.`}
                {change.reasons.slice(0, 2).map((r) => (
                  <span key={r.text} className={`block ${r.direction === "up" ? "text-good" : "text-bad"}`}>
                    {r.direction === "up" ? "↑" : "↓"} {r.text}
                  </span>
                ))}
              </>
            )}
          </p>
          <div className="tile bg-st-resume p-5">
            <span className="label-quiet">Resume shape</span>
            <span className="display mt-1 block text-[40px] leading-none tabular-nums">{view.score.readiness}</span>
            <span className="mt-1 block text-[13px] text-muted">
              Format {view.score.format} · writing {view.score.quality}
            </span>
          </div>
          <div className="tile bg-st-send p-5">
            <span className="label-quiet">Send</span>
            <QuickSend {...actions} />
          </div>
          {app && <HistoryTile key={app.id} app={app} />}
        </aside>
      </div>
    </div>
  );
}

function SaveOffer({ via, existing, onSave, onDismiss }: { via: Via; existing: boolean; onSave: (s: AppStatus) => void; onDismiss: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const what = { copy: "copied", pdf: "downloaded", docx: "downloaded", email: "opened in email", share: "shared" }[via];
  return (
    <div ref={ref} tabIndex={-1} role="region" aria-label="Save this application" className="tile tint-pop mb-4 flex flex-col gap-3 bg-fg p-5 text-bg outline-none sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold">{existing ? "Update this application?" : "Save this application?"}</p>
        <p className="text-sm opacity-80">You {what} this packet. Saving freezes this exact version, so you&apos;ll always know what they received.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-go btn-sm" onClick={() => onSave("applied")}>
          Save as applied
        </button>
        <button className="btn btn-sm bg-bg/15 text-bg hover:bg-bg/25 dark:bg-bg/15 dark:hover:bg-bg/25" onClick={() => onSave("saved")}>
          Save, not sent yet
        </button>
        <button className="btn btn-sm bg-transparent text-bg hover:bg-bg/15 dark:bg-transparent dark:hover:bg-bg/15" onClick={onDismiss}>
          Not now
        </button>
      </div>
    </div>
  );
}

interface Actions {
  copy: (what: "resume" | "letter") => void;
  pdf: () => void;
  word: () => void;
  email: () => void;
  share: () => void;
  busy: Via | null;
}

function QuickSend({ copy, pdf, word, email, busy }: Actions) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button className="btn btn-go col-span-2" onClick={pdf} disabled={!!busy}>
        {busy === "pdf" ? "Making PDFs…" : "Download PDFs"}
      </button>
      <button className="btn btn-sm" onClick={word} disabled={!!busy}>
        Word
      </button>
      <button className="btn btn-sm" onClick={email} disabled={!!busy}>
        Email
      </button>
      <button className="btn btn-sm" onClick={() => copy("resume")} disabled={!!busy}>
        Copy resume
      </button>
      <button className="btn btn-sm" onClick={() => copy("letter")} disabled={!!busy}>
        Copy letter
      </button>
    </div>
  );
}

function SendStage({ copy, pdf, word, email, share, busy, frozen }: Actions & { frozen: boolean }) {
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && !!navigator.share), []);
  const rows: { label: string; hint: string; go: () => void; via: Via; primary?: boolean }[] = [
    { label: "Download PDFs", hint: "Resume and letter, ready to attach", go: pdf, via: "pdf", primary: true },
    { label: "Download Word", hint: "Both as .docx, if you want to edit first", go: word, via: "docx" },
    { label: "Email", hint: "Opens your mail app with the letter as the message", go: email, via: "email" },
    ...(canShare ? [{ label: "Share", hint: "Send both files to another app", go: share, via: "share" as Via }] : []),
  ];
  return (
    <div>
      <h2 className="display text-[30px]">Send it</h2>
      <p className="mt-1 text-sm text-muted">{frozen ? "This is the packet as it was sent. Sending again uses the same files." : "Once it's out, you can save it with the exact files you sent."}</p>
      <div className="mt-5 grid gap-2.5">
        {rows.map((r) => (
          <button key={r.label} onClick={r.go} disabled={!!busy} className={`flex min-h-16 items-center justify-between gap-3 rounded-[16px] px-5 py-3 text-left transition ${r.primary ? "bg-tangerine text-[var(--on-tangerine)]" : "bg-bg hover:brightness-[0.98]"}`}>
            <span>
              <span className="block font-semibold">{busy === r.via ? "Working…" : r.label}</span>
              <span className="block text-[13px]">{r.hint}</span>
            </span>
            <span aria-hidden>→</span>
          </button>
        ))}
        <div className="grid grid-cols-2 gap-2.5">
          <button className="btn" onClick={() => copy("resume")} disabled={!!busy}>
            Copy resume
          </button>
          <button className="btn" onClick={() => copy("letter")} disabled={!!busy}>
            Copy letter
          </button>
        </div>
      </div>
    </div>
  );
}

function PostingStage({ view, posting, url }: { view: View; posting: string; url: string }) {
  const kinds: { id: RequirementScore["kind"]; label: string }[] = [
    { id: "required", label: "Required" },
    { id: "preferred", label: "Nice to have" },
    { id: "responsibility", label: "What you'd do" },
  ];
  const facts = [
    ["Role", view.job.title || "Not found"],
    ["Company", view.job.company || "Not found"],
    ...(view.seniority ? [["Level", view.seniority.level]] : []),
    ...(view.job.yearsRequired ? [["Years asked", `${view.job.yearsRequired}+`]] : []),
  ];
  return (
    <div>
      <h2 className="display text-[30px]">What they asked for</h2>
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k} className="rounded-[14px] bg-wash px-3.5 py-2.5">
            <dt className="label-quiet">{k}</dt>
            <dd className="mt-0.5 truncate font-semibold capitalize">{v}</dd>
          </div>
        ))}
      </dl>
      {url && (
        <p className="mt-3 truncate text-sm">
          <span className="label-quiet mr-2">Link</span>
          <a className="link" href={/^https?:\/\//i.test(url) ? url : `https://${url}`} target="_blank" rel="noreferrer noopener">
            {url}
          </a>
        </p>
      )}
      {kinds.map((k) => {
        const reqs = view.job.requirements.filter((r) => r.kind === k.id);
        if (!reqs.length) return null;
        return (
          <section key={k.id} className="mt-5">
            <h3 className="label-quiet mb-2">
              {k.label} · {reqs.length}
            </h3>
            <ul className="space-y-1.5">
              {reqs.map((r) => (
                <li key={r.id} className="rounded-[12px] bg-wash px-3.5 py-2 text-[15px]">
                  {r.text}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {view.job.keywords.length > 0 && (
        <section className="mt-5">
          <h3 className="label-quiet mb-2">Keywords</h3>
          <div className="flex flex-wrap gap-1.5">
            {view.job.keywords.slice(0, 30).map((k) => (
              <span key={k.term} className="chip">
                {k.term}
              </span>
            ))}
          </div>
        </section>
      )}
      <details className="mt-5">
        <summary className="cursor-pointer text-sm font-semibold">The posting as pasted</summary>
        <p className="mt-2 max-h-80 overflow-auto rounded-[12px] bg-wash p-3.5 text-sm whitespace-pre-wrap">{posting}</p>
      </details>
    </div>
  );
}

function MatchStage({ view }: { view: View }) {
  const s = view.score;
  return (
    <div>
      <h2 className="sr-only">Fit for this job</h2>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <span className="display text-[96px] leading-[0.8] tabular-nums">{s.alignment}</span>
        <p className="pb-1 text-sm">
          <span className="font-semibold">Fit</span> = {WEIGHTS.coverage} × coverage <span className="tabular-nums">{s.coverage}</span> + {WEIGHTS.keywords} × keywords <span className="tabular-nums">{s.keywords}</span>
          <br />
          <span className="text-muted">Fixed rules, shown in full. Not a prediction of how any employer ranks you.</span>
        </p>
      </div>
      <div className="mt-6 grid gap-3 md:grid-cols-3">
        {LANES.map((l) => {
          const reqs = s.requirements.filter(l.test);
          return (
            <section key={l.id} className="rounded-[16px] bg-bg/70 p-4">
              <h3 className="flex items-center gap-2 font-semibold">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${l.tone}`} />
                {l.label} · {reqs.length}
              </h3>
              <p className="text-[13px] text-muted">{l.hint}</p>
              <ul className="mt-3 space-y-2">
                {reqs.map((r) => (
                  <li key={r.id} className="text-sm">
                    <span className="block">{r.text}</span>
                    <span className="block text-[12px] text-muted">{r.why}</span>
                  </li>
                ))}
                {!reqs.length && <li className="text-sm text-muted">None</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {view.matched && (
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <SkillList title="Skills you show" items={view.matched.skills} />
          <SkillList title="Related" items={view.matched.related.map((r) => `${r.skill} (via ${r.via})`)} />
          <SkillList title="Missing" items={view.matched.missing} />
        </div>
      )}
      <p className="mt-5 rounded-[14px] bg-bg/70 p-4 text-sm">
        <span className="font-semibold">Never invented.</span> Every line comes from your library. To close a gap, add real experience in the{" "}
        <Link href="/library/" className="link">
          library
        </Link>{" "}
        and generate again.
      </p>
    </div>
  );
}

function SkillList({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h3 className="label-quiet mb-1.5">
        {title} · {items.length}
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {items.length ? items.map((i) => <span key={i} className="chip">{i}</span>) : <span className="text-sm text-muted">None</span>}
      </div>
    </section>
  );
}

function LetterStage({ view }: { view: View }) {
  return (
    <div>
      <h2 className="display text-[30px]">Cover letter</h2>
      <p className="mt-1 text-sm text-muted">Built from your letter paragraphs and resume lines. Labels show where each paragraph came from; they aren&apos;t in the files.</p>
      <article className="mt-5 rounded-[16px] bg-white p-5 text-[15px] leading-relaxed text-neutral-900 sm:p-8">
        {view.generated ? (
          <>
            {view.generated.letter.greeting && <p>{view.generated.letter.greeting}</p>}
            {view.generated.letter.blocks.map((b) => (
              <div key={b.id} className="mt-4">
                <span className="mb-1 inline-block rounded-full bg-st-letter px-2 py-0.5 text-[11px] font-semibold text-fg">{SOURCE_LABEL[b.source]}</span>
                <p>{b.text}</p>
              </div>
            ))}
            <p className="mt-4 whitespace-pre-line">{[view.generated.letter.signoff, view.generated.letter.name].filter(Boolean).join("\n")}</p>
          </>
        ) : (
          letterParagraphs(view.letter).map((p, i) => (
            <p key={i} className="mt-4 whitespace-pre-line first:mt-0">
              {p}
            </p>
          ))
        )}
      </article>
    </div>
  );
}

function EditBar({
  canUndo,
  undoLabel,
  onUndo,
  onReset,
  mode,
  onMode,
}: {
  canUndo: boolean;
  undoLabel?: string;
  onUndo: () => void;
  onReset: () => void;
  mode: "edit" | "preview" | null;
  onMode: (m: "edit" | "preview") => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {mode && (
        <div role="group" aria-label="View" className="flex rounded-full bg-wash p-1">
          {(["edit", "preview"] as const).map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => onMode(m)} className={`rounded-full px-3 py-1 text-[13px] font-semibold ${mode === m ? "bg-fg text-bg" : "text-muted hover:text-fg"}`}>
              {m === "edit" ? "Edit" : "Preview"}
            </button>
          ))}
        </div>
      )}
      <p className="hidden text-[13px] text-muted sm:block">{mode === "edit" ? "Tap any line for other lines from the same role." : ""}</p>
      <div className="ml-auto flex gap-2">
        <button className="btn btn-sm" onClick={onUndo} disabled={!canUndo} title={undoLabel ? `Undo: ${undoLabel}` : undefined} aria-label={undoLabel ? `Undo: ${undoLabel}` : "Undo"}>
          Undo
        </button>
        <button className="btn btn-sm" onClick={onReset}>
          Start over
        </button>
      </div>
    </div>
  );
}
