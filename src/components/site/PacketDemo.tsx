"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * The landing page's one picture: a real posting next to the resume Elevé
 * builds from the sample profile, with a line from each requirement to the
 * resume line that backs it. Everything here is what the engine produces for
 * the sample profile (Alex Rivera) and the Platform Engineer posting in
 * src/lib/engine/samples.ts: a fit of 60, with 5 requirements shown, 4 partly
 * and 1 missing. If the engine changes, check these numbers again.
 */

type Status = "shown" | "partly" | "missing";

const REQS: { id: string; text: string; kind: string; status: Status }[] = [
  { id: "k8s", text: "Kubernetes and Terraform", kind: "Required", status: "partly" },
  { id: "deploy", text: "Experience automating deployments", kind: "Required", status: "shown" },
  { id: "bash", text: "Strong Linux and Bash scripting", kind: "Required", status: "shown" },
  { id: "aws", text: "AWS Certified Solutions Architect", kind: "Nice to have", status: "shown" },
  { id: "partner", text: "Partner with product engineers", kind: "What you'd do", status: "missing" },
];

const STATUS: Record<Status, { dot: string; sr: string; stroke: string; dash?: string }> = {
  shown: { dot: "bg-good", sr: "Shown on the resume", stroke: "var(--good)" },
  partly: { dot: "bg-tangerine", sr: "Partly shown, by related experience", stroke: "var(--tangerine)", dash: "6 5" },
  missing: { dot: "bg-bad", sr: "Missing, so nothing is added", stroke: "var(--bad)", dash: "2 6" },
};

/** A highlighted phrase on the resume that a requirement points to. */
function Ev({ id, status, children }: { id: string; status: Status; children: React.ReactNode }) {
  return (
    <mark data-to={id} className={`rounded-[4px] px-0.5 text-inherit ${status === "shown" ? "bg-good-soft" : "bg-st-send"}`}>
      {children}
    </mark>
  );
}

interface Link {
  d: string;
  status: Status;
  end?: { x: number; y: number };
  dot?: { x: number; y: number };
}

export function PacketDemo() {
  const stage = useRef<HTMLDivElement>(null);
  const [links, setLinks] = useState<Link[]>([]);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const draw = () => {
      const wide = window.matchMedia("(min-width: 1024px)").matches;
      if (!wide) return setLinks([]);
      const o = el.getBoundingClientRect();
      // Lines stop at the paper's edge, level with the phrase they point to,
      // so they never run across the resume's text.
      const paper = el.querySelector("[data-paper]")?.getBoundingClientRect();
      if (!paper) return setLinks([]);
      const next: Link[] = [];
      for (const r of REQS) {
        const from = el.querySelector(`[data-from="${r.id}"]`)?.getBoundingClientRect();
        if (!from) continue;
        const x1 = from.right - o.left;
        const y1 = from.top + from.height / 2 - o.top;
        const to = el.querySelector(`[data-to="${r.id}"]`)?.getBoundingClientRect();
        if (!to) {
          const x2 = x1 + 14;
          next.push({ d: `M${x1} ${y1} H${x2}`, status: r.status, end: { x: x2 + 6, y: y1 } });
          continue;
        }
        const x2 = paper.left - o.left - 6;
        const y2 = to.top + to.height / 2 - o.top;
        const mid = x1 + (x2 - x1) * 0.62;
        next.push({ d: `M${x1} ${y1} C${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`, status: r.status, dot: { x: x2, y: y2 } });
      }
      setBox({ w: o.width, h: o.height });
      setLinks(next);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    document.fonts?.ready.then(draw);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={stage} className="relative mt-12 grid gap-6 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_120px_minmax(0,1.15fr)] lg:items-start lg:gap-0">
      <figure className="tile bg-st-posting p-6 sm:p-7" aria-label="A job posting, read by Elevé">
        <p className="display text-[30px] leading-[1.05] sm:text-[34px]">Platform Engineer</p>
        <p className="mt-1 font-semibold text-muted">Brightwave</p>
        <ul className="mt-5 space-y-2">
          {REQS.map((r) => (
            <li key={r.id} data-from={r.id} className="flex items-center gap-2.5 rounded-[14px] bg-wash px-3.5 py-2.5 font-semibold">
              <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS[r.status].dot}`} />
              <span className="min-w-0 flex-1 text-[15px] leading-snug">
                {r.text}
                <span className="sr-only">. {STATUS[r.status].sr}.</span>
              </span>
              <span className="shrink-0 text-xs text-muted">{r.kind}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">And 5 more requirements from the same posting.</p>
      </figure>

      <div aria-hidden="true" className="hidden lg:block" />

      <div className="relative lg:pb-10">
        <figure data-paper className="paper rounded-md bg-white px-6 py-7 font-[Helvetica,Arial,sans-serif] text-[#1c1b19] shadow-[0_1px_0_rgba(0,0,0,0.04),0_18px_40px_-24px_rgba(28,27,25,0.35)] sm:px-10 sm:py-9" aria-label="The tailored resume Elevé built from the sample profile">
          <p className="text-2xl font-bold">Alex Rivera</p>
          <p className="text-sm text-[#555]">Senior Full-Stack Engineer</p>
          <p className="mt-3 text-[13px] leading-relaxed">
            Full-stack engineer with 8 years of experience building web applications and cloud platforms. Hands-on with JavaScript, Node.js, React,
            PostgreSQL and <Ev id="k8s" status="partly">Docker</Ev>.
          </p>
          <p className="mt-4 border-b border-[#ddd] pb-1 text-[11px] font-bold tracking-[0.08em]">EXPERIENCE</p>
          <p className="mt-2 text-[13px] font-bold">Senior Software Engineer, Northwind Analytics</p>
          <ul className="mt-1 ml-4 list-disc space-y-0.5 text-[13px] leading-relaxed">
            <li>
              <Ev id="deploy" status="shown">Introduced Docker-based CI pipelines</Ev>, reducing release time from 2 days to 30 minutes.
            </li>
            <li>Mentored 4 junior engineers through code reviews and pairing sessions.</li>
          </ul>
          <p className="mt-3 text-[13px] font-bold">Software Engineer, Bluefin Labs</p>
          <ul className="mt-1 ml-4 list-disc space-y-0.5 text-[13px] leading-relaxed">
            <li>
              <Ev id="bash" status="shown">Automated infrastructure provisioning with Bash</Ev> and Ansible scripts.
            </li>
            <li>Built REST APIs in Express serving 2M requests per day with 99.9% uptime.</li>
          </ul>
          <p className="mt-4 border-b border-[#ddd] pb-1 text-[11px] font-bold tracking-[0.08em]">SKILLS</p>
          <p className="mt-2 text-[13px] leading-relaxed lg:pr-40">
            CI/CD, Bash, Linux, <Ev id="aws" status="shown">AWS</Ev>, JavaScript, Node.js, React, Express, PostgreSQL, Docker, Ansible
          </p>
        </figure>
        <div className="tile relative mt-4 bg-st-match p-5 lg:absolute lg:right-[-16px] lg:bottom-0 lg:mt-0 lg:w-[232px]">
          <p className="label-quiet">Fit for this job</p>
          <p className="display text-[64px] leading-[0.95]">60</p>
          <div aria-hidden="true" className="mt-2 flex gap-[3px]">
            <span className="h-[7px] flex-[5] rounded-full bg-good" />
            <span className="h-[7px] flex-[4] rounded-full bg-tangerine" />
            <span className="h-[7px] flex-[1] rounded-full bg-bad" />
          </div>
          <p className="mt-2 text-[13px]">5 shown · 4 partly · 1 missing</p>
        </div>
      </div>

      {links.length > 0 && (
        <svg aria-hidden="true" className="demo-links pointer-events-none absolute inset-0" width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`}>
          {links.map((l, i) => (
            <g key={i}>
              <path d={l.d} fill="none" stroke={STATUS[l.status].stroke} strokeWidth={2} strokeDasharray={STATUS[l.status].dash} strokeLinecap="round" />
              {l.dot && <circle cx={l.dot.x} cy={l.dot.y} r={3.5} fill={STATUS[l.status].stroke} />}
              {l.end && (
                <text x={l.end.x} y={l.end.y + 4} className="fill-bad text-xs font-semibold">
                  not added
                </text>
              )}
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
