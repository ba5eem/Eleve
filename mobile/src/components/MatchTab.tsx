import { useState } from "react";
import { Modal, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import type { Resume } from "@shared/types.ts";
import type { KeywordMatch, MatchResult } from "@shared/keywords.ts";
import { SAMPLE_POSTING } from "@shared/sample.ts";
import { TARGET_GROUP, tailorResume } from "@shared/tailor.ts";
import { uid } from "@shared/resume.ts";
import { useResumes } from "@/state/resumes";
import { actionMenu, notify } from "./menu";
import { Button, Card, Chip, Empty, Field, H, Row, Score, T, useTheme } from "./ui";

type Update = (fn: (d: Resume) => void) => void;

const IMPORTANCE: Record<string, string> = { required: "Required", responsibility: "Responsibilities", mentioned: "Mentioned", preferred: "Nice to have" };

function addToSkills(update: Update, term: string): boolean {
  let added = false;
  update((d) => {
    if (d.skills.some((g) => g.items.some((i) => i.toLowerCase() === term.toLowerCase()))) return;
    let g = d.skills.find((x) => x.name === TARGET_GROUP) ?? d.skills[0];
    if (!g) {
      g = { id: uid(), name: TARGET_GROUP, items: [] };
      d.skills.unshift(g);
    }
    g.items.push(term);
    added = true;
  });
  return added;
}

export function MatchTab({ resume: r, update, match }: { resume: Resume; update: Update; match: MatchResult | null }) {
  const [tailorOpen, setTailorOpen] = useState(false);

  const onMissing = (k: KeywordMatch) =>
    actionMenu(k.term, [
      { label: "Add to skills", run: () => notify(addToSkills(update, k.term) ? `Added “${k.term}” to skills` : "Already in your skills") },
      {
        label: "Append to summary",
        run: () => update((d) => void (d.basics.summary = `${d.basics.summary.trim().replace(/\.?$/, ".")} Experienced with ${k.term}.`.trim())),
      },
      { label: "Not relevant, hide it", destructive: true, run: () => update((d) => void d.job.ignored.push(k.term)) },
    ]);

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 10 }}>
        <H>Target job</H>
        <Field label="Job title" value={r.job.title} onChangeText={(v) => update((d) => void (d.job.title = v))} placeholder="Senior Frontend Engineer" />
        <Field label="Company" value={r.job.company} onChangeText={(v) => update((d) => void (d.job.company = v))} />
        <Field
          label="Job posting"
          multiline
          value={r.job.posting}
          onChangeText={(v) => update((d) => void (d.job.posting = v))}
          placeholder="Paste the full job description. Keywords are extracted on your phone."
          style={{ maxHeight: 260, minHeight: 120 }}
        />
        <Row wrap>
          {!r.job.posting && <Button small title="Try a sample posting" onPress={() => update((d) => void (d.job.posting = SAMPLE_POSTING))} />}
          {r.job.ignored.length > 0 && <Button small kind="ghost" title={`Restore ${r.job.ignored.length} hidden`} onPress={() => update((d) => void (d.job.ignored = []))} />}
        </Row>
      </Card>

      {!match ? (
        <Empty>Paste a job posting to see which keywords you match and which you're missing.</Empty>
      ) : (
        <>
          <Card>
            <Row style={{ gap: 14 }}>
              <Score big value={match.score} />
              <View style={{ flex: 1, gap: 2 }}>
                <H>Keyword match</H>
                <T muted small>
                  {match.matched.length} of {match.keywords.length} keywords, weighted by importance. Aim for 75%+.
                </T>
              </View>
            </Row>
            <Button kind="primary" title="✨ Quick tailor" style={{ marginTop: 12 }} onPress={() => setTailorOpen(true)} />
          </Card>
          <KeywordGroup title={`Missing (${match.missing.length})`} hint="Tap to add to skills, append to your summary, or hide." items={match.missing} missing onPress={onMissing} />
          <KeywordGroup title={`Matched (${match.matched.length})`} items={match.matched} />
        </>
      )}

      <TailorModal open={tailorOpen} onClose={() => setTailorOpen(false)} resume={r} match={match} />
    </View>
  );
}

function KeywordGroup({ title, hint, items, missing, onPress }: { title: string; hint?: string; items: KeywordMatch[]; missing?: boolean; onPress?: (k: KeywordMatch) => void }) {
  const groups = ["required", "responsibility", "mentioned", "preferred"].map((imp) => ({ imp, list: items.filter((k) => k.importance === imp) })).filter((g) => g.list.length);
  return (
    <Card style={{ gap: 10 }}>
      <H>{title}</H>
      {hint && <T muted small>{hint}</T>}
      {!items.length && <T muted small>{missing ? "Nothing missing. Nice work." : "No matches yet."}</T>}
      {groups.map(({ imp, list }) => (
        <View key={imp} style={{ gap: 6 }}>
          <T muted small style={{ fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 }}>
            {IMPORTANCE[imp]}
          </T>
          <Row wrap style={{ gap: 6 }}>
            {list.map((k) => (
              <Chip
                key={k.term}
                label={missing ? `+ ${k.term}` : k.term}
                right={k.count > 1 ? `×${k.count}` : undefined}
                tone={!missing ? "good" : imp === "required" ? "bad" : "warn"}
                onPress={onPress ? () => onPress(k) : undefined}
              />
            ))}
          </Row>
        </View>
      ))}
    </Card>
  );
}

function TailorModal({ open, onClose, resume, match }: { open: boolean; onClose: () => void; resume: Resume; match: MatchResult | null }) {
  const t = useTheme();
  const [opts, setOpts] = useState({ reorderSkills: true, reorderBullets: true, useJobTitleAsHeadline: true, asNewVersion: true });
  const [picked, setPicked] = useState<string[]>([]);
  const missing = match?.missing.filter((k) => k.source === "dictionary") ?? [];
  const Toggle = ({ k, label, hint }: { k: keyof typeof opts; label: string; hint: string }) => (
    <Row style={{ paddingVertical: 6 }}>
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: "600" }}>{label}</T>
        <T muted small>{hint}</T>
      </View>
      <Switch value={opts[k]} onValueChange={(v) => setOpts((o) => ({ ...o, [k]: v }))} trackColor={{ true: t.accent }} />
    </Row>
  );
  const apply = () => {
    const result = tailorResume(resume, { ...opts, useJobTitleAsHeadline: opts.useJobTitleAsHeadline && !!resume.job.title, addKeywords: picked });
    const store = useResumes.getState();
    if (opts.asNewVersion) {
      store.add(result);
      onClose();
      router.replace(`/resume/${result.id}`);
    } else {
      store.replace(result);
      onClose();
    }
    setPicked([]);
  };
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <Row style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: t.border, backgroundColor: t.surface }}>
          <Pressable onPress={onClose}>
            <Text style={{ color: t.accent, fontSize: 16 }}>Cancel</Text>
          </Pressable>
          <H style={{ flex: 1, textAlign: "center" }}>Quick tailor</H>
          <Pressable onPress={apply} disabled={!resume.job.posting.trim()}>
            <Text style={{ color: t.accent, fontSize: 16, fontWeight: "700" }}>Tailor</Text>
          </Pressable>
        </Row>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
          <Card>
            <Toggle k="reorderSkills" label="Matching skills first" hint="Reorders groups and skills by relevance." />
            <Toggle k="reorderBullets" label="Relevant bullets first" hint="Within each job, bullets with more keywords move up." />
            <Toggle k="useJobTitleAsHeadline" label="Job title as headline" hint={resume.job.title ? `“${resume.job.title}”` : "Add a job title first."} />
            <Toggle k="asNewVersion" label="Save as a new version" hint="Keeps this version untouched." />
          </Card>
          {missing.length > 0 && (
            <Card style={{ gap: 10 }}>
              <H>Add missing skills you actually have</H>
              <T muted small>They go into a “Key Skills” group. Nothing is added unless you select it.</T>
              <Row wrap style={{ gap: 6 }}>
                {missing.map((k) => {
                  const on = picked.includes(k.term);
                  return <Chip key={k.term} label={`${on ? "✓" : "+"} ${k.term}`} tone={on ? "accent" : "neutral"} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== k.term) : [...p, k.term]))} />;
                })}
              </Row>
            </Card>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
