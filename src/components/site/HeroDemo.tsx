"use client";

import { useEffect, useState } from "react";

const STEPS = ["Job", "Matches", "Story", "Refine", "Review"];
const REQUIREMENTS = [
  { text: "5+ years with JavaScript", evidence: "Senior Software Engineer, Northwind · 2019–now" },
  { text: "Production React apps", evidence: "Led the rebuild of the customer dashboard in React" },
  { text: "CI/CD pipelines", evidence: "Cut release time from 2 days to 40 minutes with GitHub Actions" },
  { text: "Mentoring engineers", evidence: "Mentored four junior engineers through their first year" },
];
const START = 58;
const END = 79;

/** Looping product demo: requirements get backed by real experience and alignment rises. */
export function HeroDemo() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setTick(REQUIREMENTS.length);
      return;
    }
    const id = setInterval(() => setTick((s) => (s + 1) % (REQUIREMENTS.length + 4)), 1100);
    return () => clearInterval(id);
  }, []);
  const shown = Math.min(tick, REQUIREMENTS.length);
  const score = Math.round(START + ((END - START) * shown) / REQUIREMENTS.length);
  const step = Math.min(1 + Math.floor((shown * 3) / REQUIREMENTS.length), 4);
  const color = score >= 75 ? "#4cc488" : "#f0a945";

  return (
    <div className="relative mx-auto w-full max-w-md rt-float" aria-hidden="true">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-indigo-500/30 via-fuchsia-500/20 to-sky-400/30 blur-2xl rt-glow" />
      <div className="relative rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-xs text-white/60">Senior Full-Stack Engineer · Acme</span>
          <span className="shrink-0 text-xs text-white/60">
            Alignment{" "}
            <span className="text-base font-bold tabular-nums transition-colors duration-500" style={{ color }}>
              {score}
            </span>
          </span>
        </div>
        <div className="mt-3 flex gap-1.5">
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1">
              <div className={`h-1.5 rounded-full transition-colors duration-500 ${i < step ? "bg-indigo-300/60" : i === step ? "bg-indigo-300" : "bg-white/10"}`} />
              <p className={`mt-1 text-[10px] ${i === step ? "text-white" : "text-white/40"}`}>{s}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[11px] font-medium tracking-wider text-white/40 uppercase">What the role asks for</p>
        <ul className="mt-2 space-y-2">
          {REQUIREMENTS.map((r, i) => {
            const on = i < shown;
            return (
              <li key={r.text} className={`rounded-xl border px-3 py-2 transition-all duration-500 ${on ? "border-emerald-400/30 bg-emerald-400/10" : "border-white/10 bg-white/[0.03]"}`}>
                <p className="flex items-center gap-2 text-sm font-medium text-white">
                  <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] ${on ? "bg-emerald-400 text-[#0b0d17]" : "border border-white/30"}`}>{on ? "✓" : ""}</span>
                  {r.text}
                </p>
                <p className={`mt-0.5 truncate pl-6 text-xs transition-opacity duration-500 ${on ? "text-emerald-100/80 opacity-100" : "opacity-0"}`}>{r.evidence}</p>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-white/50">{shown < REQUIREMENTS.length ? "Finding your evidence…" : "Every line comes from your own history."}</p>
      </div>
    </div>
  );
}
