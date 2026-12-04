"use client";

import { useState } from "react";
import type { Flow } from "../useFlow";
import type { Evidence, RequirementMatch } from "@/lib/engine/match";
import { confirmEvidence, rejectEvidence, restoreEvidence, unconfirmEvidence } from "@/lib/engine/flow";
import { allAchievements, isLibraryEmpty, roleLabel } from "@/lib/engine/career";
import { sampleLibrary } from "@/lib/engine/samples";
import { useCareer } from "@/lib/store";
import { Chip, CoverageDot, COVERAGE_LABEL, StepFooter, StrengthTag } from "../bits";
import { ImportResume } from "../ImportResume";
import { RoleForm } from "../RoleForm";

const KIND_LABEL = { required: "Required", responsibility: "Part of the role", preferred: "Nice to have" } as const;

export function MatchesStep({ flow, onBack, onNext }: { flow: Flow; onBack: () => void; onNext: () => void }) {
  const { app, report, rawLibrary, setApp } = flow;
  const replaceLibrary = useCareer((s) => s.replaceLibrary);
  const [importOpen, setImportOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  if (!app || !report) return null;

  if (isLibraryEmpty(rawLibrary)) {
    return (
      <div className="space-y-5">
        <div className="card p-6">
          <h2 className="text-lg font-semibold">First, a little about you</h2>
          <p className="mt-2 text-muted">
            To find your matches, Elevé needs your work history. The quickest way is to import a resume you already have. You only do this once: it&apos;s saved in your career library for every future application.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn btn-primary btn-lg" onClick={() => setImportOpen(true)}>
              Import my resume
            </button>
            <button className="btn btn-lg" onClick={() => setRoleOpen(true)}>
              Enter it myself
            </button>
          </div>
          <button className="link mt-4 text-sm" onClick={() => replaceLibrary(sampleLibrary())}>
            Or explore with a fictional sample profile
          </button>
        </div>
        <ImportResume open={importOpen} onClose={() => setImportOpen(false)} />
        {roleOpen && <RoleForm open onClose={() => setRoleOpen(false)} />}
        <StepFooter onBack={onBack} backLabel="Job">
          <button className="btn" onClick={onNext}>
            Skip and answer questions instead
          </button>
        </StepFooter>
      </div>
    );
  }

  const strong = report.requirements.filter((m) => m.coverage === "strong");
  const partial = report.requirements.filter((m) => m.coverage === "partial");
  const gaps = report.requirements.filter((m) => m.coverage === "gap");
  const nSkills = report.matchingSkills.length;
  const nExp = report.experiences.length + report.projects.length;
  const lowFit = report.requirements.length > 0 && strong.length / report.requirements.length < 0.25;
  const hidden = allAchievements(rawLibrary).filter((a) => app.rejected.includes(a.achievement.id));

  const confirm = (reqId: string, e: Evidence) => setApp((a) => confirmEvidence(a, reqId, e.id));
  const unconfirm = (reqId: string, e: Evidence) => setApp((a) => unconfirmEvidence(a, reqId, e.id));
  const reject = (e: Evidence) => setApp((a) => rejectEvidence(a, e.id));

  return (
    <div className="space-y-8">
      <div>
        <p className="text-lg leading-relaxed">
          {nSkills || nExp ? (
            <>
              We found <strong>{nSkills} matching skill{nSkills === 1 ? "" : "s"}</strong> and <strong>{nExp} experience{nExp === 1 ? "" : "s"}</strong> from your career history that could help show you&apos;re a good fit for this role.
            </>
          ) : (
            <>We didn&apos;t find direct matches in your career library yet.</>
          )}
        </p>
        {lowFit ? (
          <p className="mt-2 text-muted">This role asks for a background that&apos;s quite different from what&apos;s in your library so far. You can still continue: next, we&apos;ll ask about anything relevant you may have left out.</p>
        ) : (
          gaps.length + partial.length > 0 && <p className="mt-2 text-muted">Confirm the examples that fit. In the next step we&apos;ll ask about the {gaps.length + partial.length} requirement{gaps.length + partial.length === 1 ? "" : "s"} that need more.</p>
        )}
      </div>

      {(report.matchingSkills.length > 0 || report.relatedSkills.length > 0 || report.missingSkills.length > 0) && (
        <section className="card space-y-4 p-5">
          {report.matchingSkills.length > 0 && (
            <SkillRow label="Skills you have">
              {report.matchingSkills.map((s) => (
                <Chip key={s} tone="good">
                  ✓ {s}
                </Chip>
              ))}
            </SkillRow>
          )}
          {report.relatedSkills.length > 0 && (
            <SkillRow label="Transferable: related experience">
              {report.relatedSkills.map((r) => (
                <Chip key={r.skill} tone="warn">
                  {r.via} → {r.skill}
                </Chip>
              ))}
            </SkillRow>
          )}
          {report.missingSkills.length > 0 && (
            <SkillRow label="Not found in your library yet">
              {report.missingSkills.map((s) => (
                <Chip key={s}>{s}</Chip>
              ))}
            </SkillRow>
          )}
          {report.experiences.length > 0 && (
            <SkillRow label="Experiences that help">
              {report.experiences.map((x) => (
                <Chip key={x.role.id} tone="neutral">
                  {roleLabel(x.role)} · supports {x.requirementIds.length}
                </Chip>
              ))}
              {report.projects.map((x) => (
                <Chip key={x.project.id} tone="neutral">
                  {x.project.name} (project) · supports {x.requirementIds.length}
                </Chip>
              ))}
            </SkillRow>
          )}
        </section>
      )}

      <Group title={COVERAGE_LABEL.strong} items={strong} coverage="strong" onConfirm={confirm} onUnconfirm={unconfirm} onReject={reject} app={app} defaultOpen />
      <Group title={COVERAGE_LABEL.partial} items={partial} coverage="partial" onConfirm={confirm} onUnconfirm={unconfirm} onReject={reject} app={app} defaultOpen />
      <Group title={COVERAGE_LABEL.gap} items={gaps} coverage="gap" onConfirm={confirm} onUnconfirm={unconfirm} onReject={reject} app={app} defaultOpen={gaps.length <= 4} />

      {hidden.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">{hidden.length} example{hidden.length === 1 ? "" : "s"} you marked as not relevant</summary>
          <ul className="mt-2 space-y-2">
            {hidden.map((h) => (
              <li key={h.achievement.id} className="flex items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                <span>{h.achievement.text}</span>
                <button className="link shrink-0" onClick={() => setApp((a) => restoreEvidence(a, h.achievement.id))}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <StepFooter onBack={onBack} backLabel="Job">
        <button className="btn btn-primary btn-lg" onClick={onNext}>
          Continue: build your story →
        </button>
      </StepFooter>
    </div>
  );
}

function SkillRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="label">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Group({
  title,
  items,
  coverage,
  defaultOpen,
  ...rest
}: {
  title: string;
  items: RequirementMatch[];
  coverage: RequirementMatch["coverage"];
  defaultOpen?: boolean;
} & CardActions) {
  if (!items.length) return null;
  return (
    <section>
      <details open={defaultOpen}>
        <summary className="flex cursor-pointer list-none items-center gap-2 py-1">
          <CoverageDot coverage={coverage} />
          <h2 className="font-semibold">{title}</h2>
          <span className="text-sm text-muted">({items.length})</span>
        </summary>
        <ul className="mt-3 space-y-3">
          {items.map((m) => (
            <RequirementCard key={m.requirement.id} m={m} {...rest} />
          ))}
        </ul>
      </details>
    </section>
  );
}

interface CardActions {
  app: NonNullable<Flow["app"]>;
  onConfirm: (reqId: string, e: Evidence) => void;
  onUnconfirm: (reqId: string, e: Evidence) => void;
  onReject: (e: Evidence) => void;
}

const confirmed0 = (app: CardActions["app"], m: RequirementMatch) => (app.confirmed[m.requirement.id] ?? []).length > 0;

function RequirementCard({ m, app, onConfirm, onUnconfirm, onReject }: { m: RequirementMatch } & CardActions) {
  const [more, setMore] = useState(false);
  const ev = m.evidence.filter((e) => e.kind !== "years" || m.evidence.length === 1);
  // Strong matches need no action, so their evidence starts folded to keep the page short.
  const initial = m.coverage === "strong" && !confirmed0(app, m) ? 0 : 2;
  const shown = more ? ev : ev.slice(0, initial);
  const confirmed = new Set(app.confirmed[m.requirement.id] ?? []);
  return (
    <li className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">{m.requirement.text}</p>
        <span className="pill shrink-0 bg-surface-2 text-muted">{KIND_LABEL[m.requirement.kind]}</span>
      </div>
      <p className="mt-1 text-sm text-muted">{m.summary}</p>
      {shown.length > 0 && (
        <ul className="mt-3 space-y-2">
          {shown.map((e) => {
            const isConfirmed = confirmed.has(e.id);
            const actionable = e.kind === "achievement";
            return (
              <li key={`${e.id}-${e.skill ?? ""}`} className={`rounded-lg border px-3 py-2 text-sm ${isConfirmed ? "border-good/40 bg-good-soft/40" : "border-line bg-surface-2/50"}`}>
                <p>{e.text}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <StrengthTag strength={e.strength} />
                  <span>{e.reason}</span>
                  <span>· {e.where}</span>
                  {actionable && (
                    <span className="ml-auto flex gap-1.5">
                      {isConfirmed ? (
                        <button className="btn btn-sm btn-ghost text-good" onClick={() => onUnconfirm(m.requirement.id, e)} aria-label="Using this example. Undo">
                          ✓ Using this · Undo
                        </button>
                      ) : (
                        <>
                          <button className="btn btn-sm btn-soft" onClick={() => onConfirm(m.requirement.id, e)}>
                            Use this
                          </button>
                          <button className="btn btn-sm btn-ghost text-muted" onClick={() => onReject(e)}>
                            Not relevant
                          </button>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {ev.length > initial && (
        <button className="link mt-2 text-xs" onClick={() => setMore((v) => !v)}>
          {initial === 0 ? (more ? "Hide the evidence" : `See the evidence (${ev.length})`) : more ? "Show fewer" : `Show ${ev.length - initial} more`}
        </button>
      )}
    </li>
  );
}
