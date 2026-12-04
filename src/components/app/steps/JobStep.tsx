"use client";

import { useState } from "react";
import type { Flow } from "../useFlow";
import { Chip, StepFooter } from "../bits";
import { Field } from "@/components/ui";

export function JobStep({ flow, onNext }: { flow: Flow; onNext: () => void }) {
  const { app, job, setApp } = flow;
  const [editPosting, setEditPosting] = useState(false);
  const [showAll, setShowAll] = useState(false);
  if (!app || !job) return null;

  const ignore = (term: string) => setApp((a) => ({ ...a, ignored: [...a.ignored, term] }));
  const required = job.requirements.filter((r) => r.kind === "required");
  const responsibilities = job.requirements.filter((r) => r.kind === "responsibility");
  const preferred = job.requirements.filter((r) => r.kind === "preferred");

  return (
    <div className="space-y-6">
      <p className="text-muted">Here&apos;s what we understood from the job description. Fix anything that looks wrong, or just continue.</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Job title" value={app.job.title} onChange={(v) => setApp((a) => ({ ...a, job: { ...a.job, title: v } }))} placeholder="e.g. Platform Engineer" />
        <Field label="Company" value={app.job.company} onChange={(v) => setApp((a) => ({ ...a, job: { ...a.job, company: v } }))} placeholder="e.g. Brightwave" />
      </div>

      <section className="card p-5">
        <h2 className="font-semibold">What they&apos;re looking for</h2>
        {job.requiredSkills.length + job.preferredSkills.length === 0 && job.requirements.length === 0 ? (
          <p className="mt-2 text-sm text-muted">We couldn&apos;t find a clear list of requirements. That&apos;s fine: we&apos;ll still compare the wording with your experience.</p>
        ) : (
          <div className="mt-3 space-y-4">
            {job.requiredSkills.length > 0 && (
              <div>
                <p className="label">Key skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {job.requiredSkills.map((s) => (
                    <Chip key={s} tone="accent" onRemove={() => ignore(s)} removeLabel={`Ignore ${s}`}>
                      {s}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
            {job.preferredSkills.length > 0 && (
              <div>
                <p className="label">Nice to have</p>
                <div className="flex flex-wrap gap-1.5">
                  {job.preferredSkills.map((s) => (
                    <Chip key={s} onRemove={() => ignore(s)} removeLabel={`Ignore ${s}`}>
                      {s}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
            <ul className="grid gap-2 text-sm sm:grid-cols-3">
              {job.yearsRequired != null && <Fact label="Experience" value={`${job.yearsRequired}+ years`} />}
              {job.education.length > 0 && <Fact label="Education" value={job.education[0]} />}
              {job.certifications.length > 0 && <Fact label="Certifications" value={job.certifications.join("; ")} />}
            </ul>
            <button className="link text-sm" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
              {showAll ? "Hide" : "See"} all {job.requirements.length} requirements
            </button>
            {showAll && (
              <div className="space-y-4 text-sm">
                <ReqList title="Required" items={required.map((r) => r.text)} />
                <ReqList title="What you'll do" items={responsibilities.map((r) => r.text)} />
                <ReqList title="Nice to have" items={preferred.map((r) => r.text)} />
              </div>
            )}
          </div>
        )}
        {app.ignored.length > 0 && (
          <p className="mt-4 text-xs text-muted">
            Ignoring: {app.ignored.join(", ")}.{" "}
            <button className="link" onClick={() => setApp((a) => ({ ...a, ignored: [] }))}>
              Undo
            </button>
          </p>
        )}
      </section>

      <section>
        <button className="link text-sm" onClick={() => setEditPosting((v) => !v)} aria-expanded={editPosting}>
          {editPosting ? "Hide the job description" : "View or edit the job description"}
        </button>
        {editPosting && (
          <textarea
            className="input mt-2 min-h-64 text-sm leading-relaxed"
            value={app.job.posting}
            onChange={(e) => setApp((a) => ({ ...a, job: { ...a.job, posting: e.target.value } }))}
            aria-label="Job description"
          />
        )}
        <Field label="Job link (optional)" value={app.job.url} onChange={(v) => setApp((a) => ({ ...a, job: { ...a.job, url: v } }))} placeholder="https://…" className="mt-4 max-w-md" />
      </section>

      <StepFooter>
        <button className="btn btn-primary btn-lg" onClick={onNext}>
          Looks right: show my matches →
        </button>
      </StepFooter>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <li className="rounded-lg bg-surface-2 px-3 py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="line-clamp-2">{value}</p>
    </li>
  );
}

function ReqList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="label">{title}</p>
      <ul className="list-disc space-y-1 pl-5">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}
