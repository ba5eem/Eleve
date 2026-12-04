"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useReady } from "@/lib/store";
import { appLabel, baselineDraft, draftToResume, goTo, STEPS, stepIndex, type Step } from "@/lib/engine/application";
import { ensureBaseline, startResume } from "@/lib/engine/flow";
import { explainChange, scoreResume, type ScoreBreakdown, type ScoreChange } from "@/lib/engine/score";
import { useFlow, type Flow as FlowT } from "./useFlow";
import { Meter, NotFound, ScoreExplainer, Stepper } from "./bits";
import { Modal } from "@/components/ui";
import { JobStep } from "./steps/JobStep";
import { MatchesStep } from "./steps/MatchesStep";
import { StoryStep } from "./steps/StoryStep";
import { ResumeStep } from "./steps/ResumeStep";
import { ReviewStep } from "./steps/ReviewStep";

export function Flow() {
  const id = useSearchParams().get("id") ?? "";
  const ready = useReady();
  const flow = useFlow(id);
  if (!ready) return <p className="py-20 text-center text-sm text-muted">Loading…</p>;
  if (!flow.app) return <NotFound what="Application" />;
  return <FlowInner flow={flow} />;
}

function FlowInner({ flow }: { flow: FlowT }) {
  const { app, lib, job, score } = flow;
  const [explain, setExplain] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  // Before the draft exists, show the library's current fit as the live estimate.
  const liveScore: ScoreBreakdown | null = useMemo(() => {
    if (score) return score;
    if (!app || !job || !lib.roles.length) return null;
    return scoreResume(draftToResume(baselineDraft(lib), lib, app), job);
  }, [score, app, job, lib]);

  const [change, setChange] = useState<ScoreChange | null>(null);
  const prevScore = useRef<ScoreBreakdown | null>(null);
  useEffect(() => {
    if (prevScore.current && liveScore && (prevScore.current.alignment !== liveScore.alignment || prevScore.current.readiness !== liveScore.readiness)) {
      setChange(explainChange(prevScore.current, liveScore));
    }
    prevScore.current = liveScore;
  }, [liveScore]);

  if (!app) return null;

  const go = (step: Step) => {
    flow.transition(({ app: a, lib: l }) => {
      let next = goTo(a, step);
      if (stepIndex(step) >= stepIndex("story")) next = ensureBaseline(next, l);
      if (stepIndex(step) >= stepIndex("resume")) next = startResume(next, l);
      return { app: next, lib: l };
    });
    setChange(null);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const start = app.baseline?.alignment ?? null;
  const showMeter = app.step !== "job" && app.step !== "review" && liveScore;
  const stepNo = stepIndex(app.step);

  return (
    <div ref={top} className="scroll-mt-20">
      <div className={`mb-6 space-y-4 ${showMeter ? "" : "mx-auto max-w-3xl"}`}>
        <div className="flex items-center gap-3">
          <Link href="/app/" className="btn btn-ghost px-2" aria-label="Back to home">
            ←
          </Link>
          <div className="min-w-0">
            <p className="truncate font-semibold">{appLabel(app)}</p>
            <p className="text-xs text-muted">
              Step {stepNo + 1} of {STEPS.length} · saved automatically
            </p>
          </div>
        </div>
        <Stepper step={app.step} furthest={app.furthest} onGo={go} />
        {showMeter && (
          <div className="rounded-xl border border-line bg-surface px-4 py-2 lg:hidden">
            <Meter compact alignment={liveScore.alignment} readiness={app.draft ? liveScore.readiness : null} start={start} />
          </div>
        )}
      </div>

      <div className={showMeter ? "grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]" : "mx-auto max-w-3xl"}>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{STEPS[stepNo].title}</h1>
          <div className="mt-5">
            {app.step === "job" && <JobStep flow={flow} onNext={() => go("matches")} />}
            {app.step === "matches" && <MatchesStep flow={flow} onBack={() => go("job")} onNext={() => go("story")} />}
            {app.step === "story" && <StoryStep flow={flow} onBack={() => go("matches")} onNext={() => go("resume")} />}
            {app.step === "resume" && <ResumeStep flow={flow} onBack={() => go("story")} onNext={() => go("review")} />}
            {app.step === "review" && <ReviewStep flow={flow} onBack={() => go("resume")} />}
          </div>
        </div>
        {showMeter && (
          <aside className="hidden lg:block">
            <div className="sticky top-20 space-y-3">
              <Meter alignment={liveScore.alignment} readiness={app.draft ? liveScore.readiness : null} start={start} change={change} onExplain={() => setExplain(true)} />
              {!app.draft && <p className="px-1 text-xs text-muted">This is your career library as it stands, compared with this job. It updates as you confirm matches and add examples.</p>}
            </div>
          </aside>
        )}
      </div>
      <Modal open={explain} onClose={() => setExplain(false)} title="How the scores work">
        <ScoreExplainer />
      </Modal>
    </div>
  );
}
