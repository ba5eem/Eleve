import * as Clipboard from "expo-clipboard";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Stack, router } from "expo-router";
import { appLabel, createApplication, STEPS, stepIndex, STATUSES } from "@shared/engine/application.ts";
import { isLibraryEmpty, librarySize } from "@shared/engine/career.ts";
import { sampleLibrary, SAMPLE_POSTING } from "@shared/engine/samples.ts";
import { useApplications, useCareer } from "@/state/stores";
import { actionMenu, notify } from "@/components/menu";
import { importBackup, shareBackup } from "@/lib/export";
import { Button, Card, Field, H, HeaderButton, Row, T, useTheme } from "@/components/ui";

export default function Home() {
  const t = useTheme();
  const apps = useApplications((s) => s.apps);
  const add = useApplications((s) => s.add);
  const library = useCareer((s) => s.library);
  const replaceLibrary = useCareer((s) => s.replaceLibrary);
  const note = useCareer((s) => s.migrationNote);
  const dismissNote = useCareer((s) => s.dismissNote);
  const [posting, setPosting] = useState("");
  const sorted = useMemo(() => [...apps].sort((a, b) => b.updatedAt - a.updatedAt), [apps]);
  const inProgress = sorted.find((a) => a.status === "draft" && stepIndex(a.step) < stepIndex("review"));
  const empty = isLibraryEmpty(library);
  const size = librarySize(library);
  const words = posting.trim().split(/\s+/).filter(Boolean).length;

  const start = () => {
    const app = createApplication(posting.trim());
    add(app);
    setPosting("");
    router.push(`/apply/${app.id}`);
  };
  const trySample = () => {
    if (empty) replaceLibrary(sampleLibrary());
    setPosting(SAMPLE_POSTING);
  };
  const more = () =>
    actionMenu("More", [
      { label: "Applications", run: () => router.push("/applications") },
      { label: "Back up everything", run: () => shareBackup().catch((e) => notify("Backup failed", String(e))) },
      { label: "Restore from a backup file", run: () => importBackup().then((m) => m && notify("Restored", m)).catch((e) => notify("Couldn't read that file", String(e))) },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Row style={{ gap: 2 }}>
              <HeaderButton symbol="person.text.rectangle" fallback="☰" label="Career library" onPress={() => router.push("/library")} />
              <HeaderButton symbol="ellipsis" fallback="⋯" label="More" onPress={more} />
            </Row>
          ),
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 60 }}>
        {note && (
          <Card style={{ backgroundColor: t.accentSoft, borderColor: "transparent" }}>
            <T>{note}</T>
            <Button small kind="ghost" title="OK" onPress={dismissNote} style={{ alignSelf: "flex-end", marginTop: 6 }} />
          </Card>
        )}
        <View style={{ gap: 6 }}>
          <H style={{ fontSize: 26, fontWeight: "700" }}>Found your next opportunity?</H>
          <T muted style={{ fontSize: 16, lineHeight: 22 }}>Paste the job description and let&apos;s build a resume that shows why you&apos;re the right person.</T>
        </View>
        <Field
          multiline
          value={posting}
          onChangeText={setPosting}
          placeholder="Paste the full job description here"
          accessibilityLabel="Job description"
          style={{ minHeight: 180, maxHeight: 320 }}
        />
        <Button kind="primary" title="Find my matches →" disabled={words < 15} onPress={start} />
        {!posting && (
          <Button
            title="Paste from clipboard"
            onPress={async () => {
              const text = (await Clipboard.getStringAsync()).trim();
              if (text) setPosting(text);
            }}
          />
        )}
        {!posting && <Button kind="ghost" title="Try it with a sample job" onPress={trySample} />}

        {empty ? (
          <Card style={{ gap: 10 }}>
            <H>Tell Elevé about your experience</H>
            <T muted small>Elevé matches each job against your career history. Add it once and every application after that gets faster.</T>
            <Button kind="primary" title="Paste my resume" onPress={() => router.push("/import")} />
            <Button title="Enter it myself" onPress={() => router.push("/library")} />
            <Button kind="ghost" title="Explore with a sample profile" onPress={trySample} />
          </Card>
        ) : (
          <Pressable onPress={() => router.push("/library")} accessibilityRole="button">
            <T muted small>
              Your career library: {size.roles} roles, {size.achievements} achievements, {size.skills} skills. <T small style={{ color: t.accent }}>Review or add</T>
            </T>
          </Pressable>
        )}

        {inProgress && (
          <Pressable onPress={() => router.push(`/apply/${inProgress.id}`)} accessibilityRole="button">
            <Card style={{ gap: 4 }}>
              <T muted small>PICK UP WHERE YOU LEFT OFF</T>
              <H>{appLabel(inProgress)}</H>
              <T muted small>
                Step {stepIndex(inProgress.step) + 1} of {STEPS.length}: {STEPS[stepIndex(inProgress.step)].title}
              </T>
            </Card>
          </Pressable>
        )}

        {sorted.length > 0 && (
          <View style={{ gap: 8 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <T muted small>YOUR APPLICATIONS</T>
              {sorted.length > 5 && <Button small kind="ghost" title={`See all ${sorted.length}`} onPress={() => router.push("/applications")} />}
            </Row>
            <Card style={{ padding: 0 }}>
              {sorted.slice(0, 5).map((a, i) => (
                <Pressable key={a.id} onPress={() => router.push(`/apply/${a.id}`)} style={({ pressed }) => ({ padding: 14, borderTopWidth: i ? 1 : 0, borderColor: t.border, opacity: pressed ? 0.7 : 1 })}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <View style={{ flex: 1 }}>
                      <T numberOfLines={1} style={{ fontWeight: "600" }}>{a.job.title || "Untitled role"}</T>
                      {!!a.job.company && <T muted small numberOfLines={1}>{a.job.company}</T>}
                    </View>
                    <T muted small>{STATUSES.find((s) => s.id === a.status)?.label}</T>
                  </Row>
                </Pressable>
              ))}
            </Card>
          </View>
        )}
        <T muted small style={{ textAlign: "center" }}>
          Elevé is free and private. No ads, no in-app purchases, no account, no data collected. Everything stays on this device.
        </T>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
