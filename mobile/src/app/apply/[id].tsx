import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { appLabel, baselineDraft, draftToResume, goTo, STEPS, stepIndex, type Step } from "@shared/engine/application.ts";
import { ensureBaseline, startResume } from "@shared/engine/flow.ts";
import { explainChange, scoreResume, type ScoreBreakdown, type ScoreChange } from "@shared/engine/score.ts";
import { useFlow } from "@/state/stores";
import { Empty, H, Row, T, tap, useTheme } from "@/components/ui";
import { JobStep, MatchesStep, ResumeStep, ReviewStep, StoryStep } from "@/components/Steps";

export default function ApplyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const flow = useFlow(String(id));
  const t = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { app, lib, job, score } = flow;

  const live: ScoreBreakdown | null = useMemo(() => {
    if (score) return score;
    if (!app || !job || !lib.roles.length) return null;
    return scoreResume(draftToResume(baselineDraft(lib), lib, app), job);
  }, [score, app, job, lib]);
  const [change, setChange] = useState<ScoreChange | null>(null);
  const prev = useRef<ScoreBreakdown | null>(null);
  useEffect(() => {
    if (prev.current && live && prev.current.alignment !== live.alignment) setChange(explainChange(prev.current, live));
    prev.current = live;
  }, [live]);

  if (!app) {
    return (
      <View style={{ padding: 16 }}>
        <Empty>This application was deleted.</Empty>
      </View>
    );
  }

  const go = (step: Step) => {
    tap();
    flow.transition(({ app: a, lib: l }) => {
      let next = goTo(a, step);
      if (stepIndex(step) >= stepIndex("story")) next = ensureBaseline(next, l);
      if (stepIndex(step) >= stepIndex("resume")) next = startResume(next, l);
      return { app: next, lib: l };
    });
    setChange(null);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const idx = stepIndex(app.step);
  const max = stepIndex(app.furthest);
  const start = app.baseline?.alignment ?? null;
  const tone = (n: number) => (n >= 75 ? t.good : n >= 50 ? t.warn : t.bad);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: app.job.title || "Application" }} />
      <View style={{ backgroundColor: t.surface, borderBottomWidth: 1, borderColor: t.border, paddingHorizontal: 16, paddingVertical: 10, gap: 8 }}>
        <Row style={{ gap: 6 }}>
          {STEPS.map((s, i) => (
            <Pressable
              key={s.id}
              disabled={i > max}
              onPress={() => go(s.id)}
              hitSlop={{ top: 12, bottom: 12 }}
              accessibilityRole="button"
              accessibilityLabel={`Step ${i + 1}: ${s.title}`}
              accessibilityState={{ selected: i === idx, disabled: i > max }}
              style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i === idx ? t.accent : i <= max ? t.accent + "66" : t.border }}
            />
          ))}
        </Row>
        <Row style={{ justifyContent: "space-between" }}>
          <T small muted numberOfLines={1} style={{ flex: 1 }}>
            Step {idx + 1} of {STEPS.length} · {appLabel(app)}
          </T>
          {live && app.step !== "job" && (
            <T small>
              Alignment <T small style={{ fontWeight: "700", color: tone(live.alignment) }}>{live.alignment}</T>
              {start != null && live.alignment !== start ? <T small style={{ color: live.alignment > start ? t.good : t.bad }}>{`  ${live.alignment > start ? "+" : ""}${live.alignment - start}`}</T> : null}
            </T>
          )}
        </Row>
        {change && change.reasons[0] && app.step !== "job" && (
          <T small style={{ color: change.reasons[0].direction === "up" ? t.good : t.bad }} numberOfLines={2}>
            {change.reasons[0].direction === "up" ? "▲ " : "▼ "}
            {change.reasons[0].text}
          </T>
        )}
      </View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 80 }}>
        <H style={{ fontSize: 22, fontWeight: "700" }}>{STEPS[idx].title}</H>
        {app.step === "job" && <JobStep flow={flow} onNext={() => go("matches")} />}
        {app.step === "matches" && <MatchesStep flow={flow} onNext={() => go("story")} />}
        {app.step === "story" && <StoryStep flow={flow} onNext={() => go("resume")} />}
        {app.step === "resume" && <ResumeStep flow={flow} onNext={() => go("review")} scrollTop={() => scroll.current?.scrollTo({ y: 0, animated: true })} />}
        {app.step === "review" && <ReviewStep flow={flow} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
