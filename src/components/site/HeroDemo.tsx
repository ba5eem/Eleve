"use client";

import { useEffect, useState } from "react";

const KEYWORDS = ["React", "TypeScript", "Node.js", "PostgreSQL", "Kubernetes", "CI/CD", "GraphQL", "AWS"];
const START = 42;
const END = 91;

/** Looping product demo: keywords get matched and the score climbs. */
export function HeroDemo() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % (KEYWORDS.length + 4)), 700);
    return () => clearInterval(id);
  }, []);
  const matched = Math.min(step, KEYWORDS.length);
  const score = Math.round(START + ((END - START) * matched) / KEYWORDS.length);
  const r = 42;
  const c = 2 * Math.PI * r;
  const color = score >= 80 ? "#4cc488" : score >= 60 ? "#f0a945" : "#ff7676";

  return (
    <div className="relative mx-auto w-full max-w-md rt-float">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-indigo-500/30 via-fuchsia-500/20 to-sky-400/30 blur-2xl rt-glow" />
      <div className="relative rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-3 text-xs text-white/50">Senior Full-Stack Engineer · Acme</span>
        </div>
        <div className="mt-5 flex items-center gap-5">
          <div className="relative grid h-28 w-28 shrink-0 place-items-center">
            <svg width="112" height="112" className="-rotate-90">
              <circle cx="56" cy="56" r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="10" />
              <circle
                cx="56"
                cy="56"
                r={r}
                fill="none"
                stroke={color}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - score / 100)}
                style={{ transition: "stroke-dashoffset 600ms ease, stroke 600ms ease" }}
              />
            </svg>
            <span className="absolute text-3xl font-bold text-white tabular-nums">{score}</span>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">ATS match score</p>
            <p className="mt-1 text-xs leading-relaxed text-white/60">
              {matched < KEYWORDS.length ? "Adding missing keywords…" : "Ready to apply. Download PDF."}
            </p>
            <div className="mt-3 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-fuchsia-400 transition-all duration-500" style={{ width: `${(matched / KEYWORDS.length) * 100}%` }} />
            </div>
          </div>
        </div>
        <p className="mt-5 text-[11px] font-medium tracking-wider text-white/40 uppercase">Keywords from the job posting</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {KEYWORDS.map((k, i) => (
            <span
              key={k}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-500 ${
                i < matched ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-200" : "border-white/15 bg-white/5 text-white/60"
              }`}
            >
              {i < matched ? "✓ " : "+ "}
              {k}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
