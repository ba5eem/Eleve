import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { parseResumeText, type ParseResult } from "@shared/engine/import.ts";
import { allAchievements, mergeLibraries, roleLabel } from "@shared/engine/career.ts";
import { useCareer } from "@/state/stores";
import { notify } from "@/components/menu";
import { Button, Card, Field, H, T } from "@/components/ui";

/** Import a resume by pasting its text. Read on the device; nothing is uploaded. */
export default function ImportScreen() {
  const setLibrary = useCareer((s) => s.setLibrary);
  const [text, setText] = useState("");
  const [result, setResult] = useState<ParseResult | null>(null);
  const lib = result?.library;

  const save = () => {
    if (!result) return;
    let msg = "";
    setLibrary((l) => {
      const { library, report } = mergeLibraries(l, result.library);
      msg = `Added ${report.rolesAdded} roles and ${report.achievementsAdded} achievements.${report.duplicatesSkipped ? ` Skipped ${report.duplicatesSkipped} duplicates.` : ""}`;
      return library;
    });
    notify("Saved to your career library", msg);
    router.back();
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }}>
      {!lib ? (
        <>
          <T muted>Copy the text of your resume (from Word, Google Docs or a PDF) and paste it below. We&apos;ll find your roles, achievements, skills and education.</T>
          <Field multiline value={text} onChangeText={setText} placeholder="Paste your resume text" accessibilityLabel="Resume text" style={{ minHeight: 260 }} />
          <Button kind="primary" title="Read my resume" disabled={text.trim().split(/\s+/).length < 20} onPress={() => setResult(parseResumeText(text))} />
        </>
      ) : (
        <>
          <H>Here&apos;s what we found</H>
          <T muted>
            {lib.roles.length} roles · {allAchievements(lib).length} achievements · {lib.skills.length} skills · {lib.credentials.length} education and certifications
          </T>
          {lib.roles.map((r) => (
            <Card key={r.id} style={{ gap: 4 }}>
              <T style={{ fontWeight: "600" }}>{roleLabel(r)}</T>
              <T muted small>
                {[r.start, r.end].filter(Boolean).join(" – ")} · {r.achievements.length} achievements
              </T>
            </Card>
          ))}
          <View style={{ gap: 8 }}>
            <Button kind="primary" title="Add to my career library" onPress={save} />
            <Button kind="ghost" title="Try again" onPress={() => setResult(null)} />
          </View>
        </>
      )}
    </ScrollView>
  );
}
