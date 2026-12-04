import { useMemo, useState } from "react";
import { Pressable, Switch, View } from "react-native";
import { router } from "expo-router";
import type { FlowApi } from "@shared/state/flow-hook.ts";
import {
  draftToResume,
  recordScore,
  saveVersion,
  setStatus,
  SECTION_LABEL,
  sectionAdvice,
  sectionsFor,
  STATUSES,
  storyQuestions,
  suggestImprovement,
  type Draft,
  type ResumeSection,
} from "@shared/engine/application.ts";
import { answerWithNew, confirmEvidence, finishExport, rejectEvidence, setDraft, skipRequirement, unconfirmEvidence, unskipRequirement } from "@shared/engine/flow.ts";
import { biggestGains } from "@shared/engine/score.ts";
import { findSimilarAchievements, isLibraryEmpty, roleLabel } from "@shared/engine/career.ts";
import { addSkills } from "@shared/engine/library-ops.ts";
import type { Target } from "@shared/engine/library-ops.ts";
import { sampleLibrary } from "@shared/engine/samples.ts";
import { canonicalSkill, skillsIn } from "@shared/engine/skills.ts";
import { hasNumber } from "@shared/engine/text.ts";
import type { RequirementMatch } from "@shared/engine/match.ts";
import { uid } from "@shared/resume.ts";
import { useCareer } from "@/state/stores";
import { actionMenu, notify } from "./menu";
import { copyPlainText, shareDocx, shareLink, shareMarkdown, sharePdf, shareResumeLink } from "@/lib/export";
import { Button, Card, Chip, Field, H, IconButton, Row, Segmented, T, useTheme } from "./ui";

type P = { flow: FlowApi };
const KIND = { required: "Required", responsibility: "Part of the role", preferred: "Nice to have" } as const;

function Label({ children }: { children: React.ReactNode }) {
  return (
    <T muted small style={{ fontWeight: "600" }}>
      {children}
    </T>
  );
}

// ---------------------------------------------------------------------------

export function JobStep({ flow, onNext }: P & { onNext: () => void }) {
  const { app, job, setApp } = flow;
  const [all, setAll] = useState(false);
  if (!app || !job) return null;
  const ignore = (s: string) => setApp((a) => ({ ...a, ignored: [...a.ignored, s] }));
  return (
    <View style={{ gap: 14 }}>
      <T muted>Here&apos;s what we understood. Fix anything that looks wrong, or just continue.</T>
      <Field label="Job title" value={app.job.title} onChangeText={(v) => setApp((a) => ({ ...a, job: { ...a.job, title: v } }))} />
      <Field label="Company" value={app.job.company} onChangeText={(v) => setApp((a) => ({ ...a, job: { ...a.job, company: v } }))} />
      <Card style={{ gap: 10 }}>
        <H>What they&apos;re looking for</H>
        {job.requiredSkills.length > 0 && (
          <>
            <Label>KEY SKILLS (tap to ignore one)</Label>
            <Row wrap>
              {job.requiredSkills.map((s) => (
                <Chip key={s} label={s} tone="accent" onPress={() => ignore(s)} />
              ))}
            </Row>
          </>
        )}
        {job.preferredSkills.length > 0 && (
          <>
            <Label>NICE TO HAVE</Label>
            <Row wrap>
              {job.preferredSkills.map((s) => (
                <Chip key={s} label={s} onPress={() => ignore(s)} />
              ))}
            </Row>
          </>
        )}
        {job.yearsRequired != null && <T small>Experience: {job.yearsRequired}+ years</T>}
        {job.education[0] && <T small>Education: {job.education[0]}</T>}
        <Button small kind="ghost" title={all ? "Hide requirements" : `See all ${job.requirements.length} requirements`} onPress={() => setAll(!all)} />
        {all && job.requirements.map((r) => <T key={r.id} small>• {r.text} <T small muted>({KIND[r.kind]})</T></T>)}
        {app.ignored.length > 0 && <Button small kind="ghost" title={`Ignoring ${app.ignored.join(", ")} · Undo`} onPress={() => setApp((a) => ({ ...a, ignored: [] }))} />}
      </Card>
      <Button kind="primary" title="Looks right: show my matches →" onPress={onNext} />
    </View>
  );
}

// ---------------------------------------------------------------------------

export function MatchesStep({ flow, onNext }: P & { onNext: () => void }) {
  const { app, report, rawLibrary, setApp } = flow;
  const replaceLibrary = useCareer((s) => s.replaceLibrary);
  if (!app || !report) return null;
  if (isLibraryEmpty(rawLibrary)) {
    return (
      <Card style={{ gap: 10 }}>
        <H>First, a little about you</H>
        <T muted>To find your matches, Elevé needs your work history. You only do this once.</T>
        <Button kind="primary" title="Paste my resume" onPress={() => router.push("/import")} />
        <Button title="Enter it myself" onPress={() => router.push("/library")} />
        <Button kind="ghost" title="Explore with a sample profile" onPress={() => replaceLibrary(sampleLibrary())} />
        <Button kind="ghost" title="Skip and answer questions instead" onPress={onNext} />
      </Card>
    );
  }
  const strong = report.requirements.filter((m) => m.coverage === "strong");
  const partial = report.requirements.filter((m) => m.coverage === "partial");
  const gaps = report.requirements.filter((m) => m.coverage === "gap");
  const nExp = report.experiences.length + report.projects.length;
  const lowFit = report.requirements.length > 0 && strong.length / report.requirements.length < 0.25;
  return (
    <View style={{ gap: 14 }}>
      <T style={{ fontSize: 17, lineHeight: 24 }}>
        {report.matchingSkills.length || nExp
          ? `We found ${report.matchingSkills.length} matching skill${report.matchingSkills.length === 1 ? "" : "s"} and ${nExp} experience${nExp === 1 ? "" : "s"} from your career history that could help show you're a good fit.`
          : "We didn't find direct matches in your career library yet."}
      </T>
      {lowFit && <T muted>This role asks for a background that&apos;s quite different from your library so far. You can still continue; next we&apos;ll ask about anything you may have left out.</T>}
      <Card style={{ gap: 8 }}>
        {report.matchingSkills.length > 0 && (
          <>
            <Label>SKILLS YOU HAVE</Label>
            <Row wrap>{report.matchingSkills.map((s) => <Chip key={s} label={`✓ ${s}`} tone="good" />)}</Row>
          </>
        )}
        {report.relatedSkills.length > 0 && (
          <>
            <Label>TRANSFERABLE</Label>
            <Row wrap>{report.relatedSkills.map((r) => <Chip key={r.skill} label={`${r.via} → ${r.skill}`} tone="warn" />)}</Row>
          </>
        )}
        {report.missingSkills.length > 0 && (
          <>
            <Label>NOT IN YOUR LIBRARY YET</Label>
            <Row wrap>{report.missingSkills.map((s) => <Chip key={s} label={s} />)}</Row>
          </>
        )}
      </Card>
      {[
        { title: "Backed by your experience", items: strong },
        { title: "Could use an example", items: partial },
        { title: "Not covered yet", items: gaps },
      ].map((g) =>
        g.items.length ? (
          <View key={g.title} style={{ gap: 8 }}>
            <H>
              {g.title} ({g.items.length})
            </H>
            {g.items.map((m) => (
              <ReqCard key={m.requirement.id} m={m} confirmed={app.confirmed[m.requirement.id] ?? []} onUse={(id) => setApp((a) => confirmEvidence(a, m.requirement.id, id))} onUndo={(id) => setApp((a) => unconfirmEvidence(a, m.requirement.id, id))} onReject={(id) => setApp((a) => rejectEvidence(a, id))} />
            ))}
          </View>
        ) : null,
      )}
      <Button kind="primary" title="Continue: build your story →" onPress={onNext} />
    </View>
  );
}

function ReqCard({ m, confirmed, onUse, onUndo, onReject }: { m: RequirementMatch; confirmed: string[]; onUse: (id: string) => void; onUndo: (id: string) => void; onReject: (id: string) => void }) {
  const t = useTheme();
  const all = m.evidence.filter((e) => e.kind === "achievement");
  // Strong matches need no action, so their evidence starts folded to keep the screen short.
  const folded = m.coverage === "strong" && !confirmed.length;
  const [open, setOpen] = useState(!folded);
  const ev = open ? all.slice(0, 2) : [];
  return (
    <Card style={{ gap: 6 }}>
      <T style={{ fontWeight: "600" }}>{m.requirement.text}</T>
      <T muted small>
        {KIND[m.requirement.kind]} · {m.summary}
      </T>
      {ev.map((e) => {
        const on = confirmed.includes(e.id);
        return (
          <View key={e.id} style={{ backgroundColor: on ? t.goodSoft : t.surface2, borderRadius: 10, padding: 10, gap: 4 }}>
            <T small>{e.text}</T>
            <T muted small>
              {e.reason} · {e.where}
            </T>
            <Row>
              {on ? <Button small kind="ghost" title="✓ Using this · Undo" onPress={() => onUndo(e.id)} /> : <><Button small title="Use this" onPress={() => onUse(e.id)} /><Button small kind="ghost" title="Not relevant" onPress={() => onReject(e.id)} /></>}
            </Row>
          </View>
        );
      })}
      {folded && all.length > 0 && <Button small kind="ghost" title={open ? "Hide the evidence" : `See the evidence (${all.length})`} onPress={() => setOpen((v) => !v)} style={{ alignSelf: "flex-start" }} />}
    </Card>
  );
}

// ---------------------------------------------------------------------------

export function StoryStep({ flow, onNext }: P & { onNext: () => void }) {
  const { app, lib, rawLibrary, report, setApp, transition } = flow;
  const t = useTheme();
  const questions = useMemo(() => (app && report ? storyQuestions(app, lib, report, 12) : []), [app, lib, report]);
  const [text, setText] = useState("");
  const [target, setTarget] = useState<Target>(rawLibrary.roles[0] ? { kind: "role", id: rawLibrary.roles[0].id } : { kind: "loose" });
  const [save, setSave] = useState(true);
  if (!app || !report) return null;
  const q = questions[0];
  if (!q) {
    return (
      <View style={{ gap: 14 }}>
        <Card style={{ gap: 6 }}>
          <H>Your story is ready</H>
          <T muted>
            {report.requirements.filter((m) => m.coverage === "strong").length} of {report.requirements.length} requirements are backed by examples from your experience. Next, we&apos;ll put your resume together.
          </T>
        </Card>
        <Button kind="primary" title="Build my resume →" onPress={onNext} />
      </View>
    );
  }
  const dup = text.trim().length > 20 ? findSimilarAchievements(rawLibrary, text)[0] : undefined;
  const targetLabel = target.kind === "role" ? roleLabel(rawLibrary.roles.find((r) => r.id === target.id) ?? { title: "", company: "" }) : target.kind === "project" ? rawLibrary.projects.find((p) => p.id === target.id)?.name ?? "Project" : "Somewhere else";
  const pickTarget = () =>
    actionMenu("Where did you do this?", [
      ...rawLibrary.roles.map((r) => ({ label: roleLabel(r), run: () => setTarget({ kind: "role", id: r.id }) })),
      ...rawLibrary.projects.map((p) => ({ label: `${p.name} (project)`, run: () => setTarget({ kind: "project", id: p.id }) })),
      { label: "Somewhere else (volunteering, study, side work)", run: () => setTarget({ kind: "loose" }) },
    ]);
  const add = () => {
    const skills = skillsIn(text).filter((s) => q.skills.includes(s));
    transition((s) => answerWithNew(s, q.requirementId, text, target, { saveToLibrary: save, skills, addSkillsToLibrary: save }));
    setText("");
  };
  return (
    <View style={{ gap: 14 }}>
      <T muted>Answer what you can and skip the rest. We&apos;ll never add anything you didn&apos;t tell us.</T>
      <Card style={{ gap: 10 }}>
        <T muted small>
          {KIND[q.kind]} · {questions.length} to go
        </T>
        <H style={{ fontSize: 18, lineHeight: 24 }}>{q.prompt}</H>
        <T muted small>{q.hint}</T>
        {q.suggestions.length > 0 && <Label>FROM YOUR CAREER LIBRARY</Label>}
        {q.suggestions.map((s) => (
          <View key={s.id} style={{ backgroundColor: t.surface2, borderRadius: 10, padding: 10, gap: 6 }}>
            <T small>{s.text}</T>
            <T muted small>{s.where} · {s.reason}</T>
            <Button small title="Use this" onPress={() => setApp((a) => confirmEvidence(a, q.requirementId, s.id))} style={{ alignSelf: "flex-start" }} />
          </View>
        ))}
        <Label>OR WRITE A NEW EXAMPLE</Label>
        <Field multiline value={text} onChangeText={setText} placeholder="What you did, with what, and the result" accessibilityLabel="Your example" style={{ minHeight: 90 }} />
        {text.split(/\s+/).length >= 6 && !hasNumber(text) && <T muted small>Tip: a number makes it stronger, if you have one.</T>}
        <Pressable onPress={pickTarget} accessibilityRole="button">
          <T small>
            Where: <T small style={{ color: t.accent }}>{targetLabel} ▾</T>
          </T>
        </Pressable>
        <Row style={{ justifyContent: "space-between" }}>
          <T small style={{ flex: 1 }}>Save to my career library for future applications</T>
          <Switch value={save} onValueChange={setSave} accessibilityLabel="Save to my career library" />
        </Row>
        {dup && (
          <View style={{ backgroundColor: t.warnSoft, borderRadius: 10, padding: 10, gap: 6 }}>
            <T small>This looks like something already in your library: “{dup.located.achievement.text}”</T>
            <Button small title="Use that one" onPress={() => { setApp((a) => confirmEvidence(a, q.requirementId, dup.located.achievement.id)); setText(""); }} style={{ alignSelf: "flex-start" }} />
          </View>
        )}
        <Button kind="primary" title="Add this example" disabled={text.trim().split(/\s+/).length < 4} onPress={add} />
        <Button kind="ghost" title="I don't have this. Skip for now" onPress={() => setApp((a) => skipRequirement(a, q.requirementId))} />
      </Card>
      <Button title="Build my resume →" onPress={onNext} />
    </View>
  );
}

// ---------------------------------------------------------------------------

export function ResumeStep({ flow, onNext, scrollTop }: P & { onNext: () => void; scrollTop: () => void }) {
  const { app, lib, job, report, score, setApp, changeLibrary } = flow;
  const t = useTheme();
  const [skill, setSkill] = useState("");
  const sections = useMemo(() => (app?.draft && report ? sectionsFor(app.draft, report) : []), [app?.draft, report]);
  if (!app?.draft || !job || !report || !score) return <T muted>Putting your resume together…</T>;
  const draft = app.draft;
  const section = sections.includes(app.section) ? app.section : sections[0];
  const idx = sections.indexOf(section);
  const advice = sectionAdvice(section, draft, job, report, score);
  const edit = (fn: (d: Draft) => void) => {
    const d = structuredClone(draft);
    fn(d);
    setApp((a) => setDraft(a, lib, d));
  };
  const goSection = (s: ResumeSection) => {
    setApp((a) => recordScore({ ...a, section: s, reviewed: a.reviewed.includes(section) ? a.reviewed : [...a.reviewed, section] }, `Reviewed ${SECTION_LABEL[section].toLowerCase()}`, score));
    scrollTop();
  };
  const improve = () => {
    const imp = suggestImprovement(section, draft, lib, app, job, report);
    if (!imp) return notify("Looks good", "This section already makes good use of your library. To strengthen it, add examples in Build your story.");
    actionMenu(`Suggested change: alignment ${imp.before.alignment} → ${imp.after.alignment}`, [{ label: "Apply", run: () => setApp((a) => setDraft(a, lib, imp.draft, `Improved ${SECTION_LABEL[section].toLowerCase()}`)) }]);
  };
  const short: Record<ResumeSection, string> = { summary: "Summary", experience: "Experience", skills: "Skills", projects: "Projects", education: "Education" };
  return (
    <View style={{ gap: 14 }}>
      <Segmented value={section} options={sections.map((s) => ({ id: s, label: short[s] }))} onChange={(s) => setApp((a) => ({ ...a, section: s }))} />
      {section === "summary" && (
        <Card style={{ gap: 10 }}>
          <Field label="Headline" value={draft.headline} onChangeText={(v) => edit((d) => void (d.headline = v))} />
          <Field label="Professional summary" multiline value={draft.summary} onChangeText={(v) => edit((d) => void (d.summary = v))} style={{ minHeight: 120 }} />
        </Card>
      )}
      {section === "experience" &&
        draft.roles.map((r, ri) => (
          <Card key={r.roleId} style={{ gap: 8, opacity: r.include ? 1 : 0.6 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: "600" }}>{roleLabel(r)}</T>
                <T muted small>{[r.start, r.end].filter(Boolean).join(" – ")}</T>
              </View>
              <Switch value={r.include} onValueChange={(v) => edit((d) => void (d.roles[ri].include = v))} accessibilityLabel={`Include ${roleLabel(r)}`} />
            </Row>
            {r.include &&
              r.bullets.map((b, bi) => (
                <Row key={b.id} style={{ alignItems: "flex-start" }}>
                  <View style={{ flex: 1 }}>
                    <Field multiline value={b.text} onChangeText={(v) => edit((d) => void (d.roles[ri].bullets[bi].text = v))} accessibilityLabel={`Bullet ${bi + 1}`} />
                  </View>
                  <View>
                    <IconButton icon="↑" label="Move up" onPress={() => bi > 0 && edit((d) => { const x = d.roles[ri].bullets; [x[bi - 1], x[bi]] = [x[bi], x[bi - 1]]; })} />
                    <IconButton icon="✕" label="Remove bullet" onPress={() => edit((d) => void d.roles[ri].bullets.splice(bi, 1))} />
                  </View>
                </Row>
              ))}
            {r.include && (
              <Row wrap>
                <Button small kind="ghost" title="+ New bullet" onPress={() => edit((d) => void d.roles[ri].bullets.push({ id: uid(), text: "" }))} />
                {(() => {
                  const used = new Set(r.bullets.map((b) => b.sourceId));
                  const more = (lib.roles.find((x) => x.id === r.roleId)?.achievements ?? []).filter((a) => !used.has(a.id));
                  return more.length ? (
                    <Button small kind="ghost" title={`+ From library (${more.length})`} onPress={() => actionMenu("Add an achievement", more.slice(0, 8).map((a) => ({ label: a.text.slice(0, 90), run: () => edit((d) => void d.roles[ri].bullets.push({ id: uid(), text: a.text, sourceId: a.id })) })))} />
                  ) : null;
                })()}
              </Row>
            )}
          </Card>
        ))}
      {section === "skills" && (
        <Card style={{ gap: 10 }}>
          <Label>ON THIS RESUME (tap to remove)</Label>
          <Row wrap>
            {draft.skills.map((s, i) => (
              <Chip key={s} label={s} right="✕" tone={[...job.requiredSkills, ...job.preferredSkills].includes(canonicalSkill(s)) ? "good" : "neutral"} onPress={() => edit((d) => void d.skills.splice(i, 1))} />
            ))}
          </Row>
          {report.matchingSkills.filter((s) => !draft.skills.includes(s)).length > 0 && (
            <>
              <Label>YOU HAVE EXPERIENCE WITH</Label>
              <Row wrap>
                {report.matchingSkills.filter((s) => !draft.skills.includes(s)).map((s) => (
                  <Chip key={s} label={`+ ${s}`} tone="warn" onPress={() => edit((d) => void d.skills.push(s))} />
                ))}
              </Row>
            </>
          )}
          <Row>
            <Field value={skill} onChangeText={setSkill} placeholder="Add a skill you have" style={{ flex: 1 }} accessibilityLabel="Add a skill" />
            <Button title="Add" disabled={!skill.trim()} onPress={() => { const c = canonicalSkill(skill); edit((d) => void d.skills.push(c)); changeLibrary((l) => addSkills(l, [c])); setSkill(""); }} />
          </Row>
        </Card>
      )}
      {section === "projects" &&
        (draft.projects.length ? (
          draft.projects.map((p, i) => (
            <Card key={p.projectId}>
              <Row style={{ justifyContent: "space-between" }}>
                <T style={{ fontWeight: "600", flex: 1 }}>{p.name}</T>
                <Switch value={p.include} onValueChange={(v) => edit((d) => void (d.projects[i].include = v))} accessibilityLabel={`Include ${p.name}`} />
              </Row>
            </Card>
          ))
        ) : (
          <T muted>No projects in your library. This section is optional.</T>
        ))}
      {section === "education" && (
        <Card style={{ gap: 8 }}>
          {draft.credentials.length === 0 && <T muted>Nothing here yet. Add education in your career library if it&apos;s relevant.</T>}
          {draft.credentials.map((c, i) => (
            <Row key={c.id} style={{ justifyContent: "space-between" }}>
              <T style={{ flex: 1 }}>{[c.title, c.org, c.year].filter(Boolean).join(", ")}</T>
              <Switch value={c.include} onValueChange={(v) => edit((d) => void (d.credentials[i].include = v))} accessibilityLabel={`Include ${c.title}`} />
            </Row>
          ))}
        </Card>
      )}
      <Card style={{ gap: 6, backgroundColor: t.surface2 }}>
        {advice.strengths.map((s, i) => <T key={`s${i}`} small style={{ color: t.good }}>✓ {s}</T>)}
        {advice.suggestions.map((s, i) => <T key={`i${i}`} small>→ {s}</T>)}
        <Button small title="Suggest an improvement" onPress={improve} style={{ marginTop: 4 }} />
      </Card>
      <Button kind="primary" title={idx < sections.length - 1 ? `Continue: ${short[sections[idx + 1]]} →` : "Review my resume →"} onPress={() => (idx < sections.length - 1 ? goSection(sections[idx + 1]) : (goSection(section), onNext()))} />
    </View>
  );
}

// ---------------------------------------------------------------------------

export function ReviewStep({ flow }: P) {
  const { app, lib, score, setApp, transition } = flow;
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  if (!app?.draft || !score) return null;
  const resume = draftToResume(app.draft, lib, app);
  const supported = score.requirements.filter((r) => r.status === "shown");
  const missing = score.requirements.filter((r) => r.status === "missing");
  const issues = score.checks.filter((c) => c.status !== "pass");
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      transition((s) => finishExport({ app: saveVersion(s.app, s.lib, label), lib: s.lib }));
    } catch (e) {
      notify("Export failed", String(e));
    } finally {
      setBusy(false);
    }
  };
  const bar = (label: string, v: number) => (
    <View style={{ gap: 3 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <T small>{label}</T>
        <T small style={{ fontWeight: "700" }}>{v}</T>
      </Row>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surface2 }}>
        <View style={{ width: `${v}%`, height: 6, borderRadius: 3, backgroundColor: v >= 75 ? t.good : v >= 50 ? t.warn : t.bad }} />
      </View>
    </View>
  );
  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 10 }}>
        <H>Your resume is ready</H>
        <Button kind="primary" title="Share PDF" loading={busy} onPress={() => run("PDF export", () => sharePdf(resume))} />
        <Row>
          <Button title="Word" style={{ flex: 1 }} disabled={busy} onPress={() => run("Word export", () => shareDocx(resume))} />
          <Button title="Markdown" style={{ flex: 1 }} disabled={busy} onPress={() => run("Markdown export", () => shareMarkdown(resume))} />
        </Row>
        <Button kind="ghost" title="Copy as plain text" onPress={() => copyPlainText(resume).then(() => notify("Copied", "Ready to paste into an application form."))} />
        {shareLink(resume) && <Button kind="ghost" title="Share read-only link" onPress={() => shareResumeLink(resume)} />}
        <Button small kind="ghost" title={`Status: ${STATUSES.find((s) => s.id === app.status)?.label} ▾`} onPress={() => actionMenu("Application status", STATUSES.map((s) => ({ label: s.label, run: () => setApp((a) => setStatus(a, s.id)) })))} />
      </Card>
      <Card style={{ gap: 10 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <H>Job alignment</H>
          <T>{app.baseline ? `${app.baseline.alignment} → ` : ""}<T style={{ fontWeight: "700" }}>{score.alignment}</T></T>
        </Row>
        {bar("Requirement coverage", score.coverage)}
        {bar("Evidence-backed keywords", score.keywords)}
        <Row style={{ justifyContent: "space-between" }}>
          <H>Resume readiness</H>
          <T style={{ fontWeight: "700" }}>{score.readiness}</T>
        </Row>
        {bar("Formatting and parsing", score.format)}
        {bar("Content quality", score.quality)}
        <T muted small>Estimates from fixed rules, not a prediction of any employer&apos;s system.</T>
      </Card>
      {biggestGains(score, 3).length > 0 && (
        <Card style={{ gap: 10 }}>
          <H>Where your score could still grow</H>
          <T small muted>Only act on these if they&apos;re true for you.</T>
          {biggestGains(score, 3).map((g) => (
            <View key={g.requirementId} style={{ gap: 4, borderTopWidth: 1, borderColor: t.border, paddingTop: 8 }}>
              <Row style={{ justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                <T small style={{ flex: 1, fontWeight: "600" }}>{g.text}</T>
                <T small style={{ color: t.accent, fontWeight: "700" }}>about +{g.points}</T>
              </Row>
              <T small muted>{g.advice}</T>
              <Button
                small
                title={g.action === "add-example" ? "Add an example" : "Edit experience"}
                style={{ alignSelf: "flex-start" }}
                onPress={() => setApp((a) => (g.action === "add-example" ? { ...unskipRequirement(a, g.requirementId), step: "story" } : { ...a, step: "resume", section: "experience" }))}
              />
            </View>
          ))}
        </Card>
      )}
      <Card style={{ gap: 6 }}>
        <H>Requirements</H>
        <T small style={{ color: t.good }}>✓ {supported.length} of {score.requirements.length} fully supported</T>
        {missing.map((r) => <T key={r.id} small muted>○ {r.text}</T>)}
        {missing.length > 0 && <T small muted>Gaps are normal. Leave out what you don&apos;t have.</T>}
      </Card>
      {(issues.length > 0 || score.warnings.length > 0) && (
        <Card style={{ gap: 6 }}>
          <H>Things to check</H>
          {score.warnings.map((w, i) => <T key={i} small style={{ color: t.warn }}>{w}</T>)}
          {issues.map((c) => <T key={c.id} small>• {c.label}: <T small muted>{c.tip ?? c.detail}</T></T>)}
        </Card>
      )}
      <Button title="Start another application" onPress={() => router.replace("/")} />
    </View>
  );
}
