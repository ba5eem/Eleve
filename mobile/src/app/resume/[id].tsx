import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { analyzeResume } from "@shared/ats.ts";
import { extractKeywords } from "@shared/keywords.ts";
import type { Resume } from "@shared/types.ts";
import { useResumes } from "@/state/resumes";
import { copyPlainText, hasShareLinks, shareDocx, shareMarkdown, sharePdf, shareResumeLink } from "@/lib/export";
import { actionMenu, notify } from "@/components/menu";
import { Empty, HeaderButton, Segmented, useTheme } from "@/components/ui";
import { EditTab } from "@/components/EditTab";
import { MatchTab } from "@/components/MatchTab";
import { LibraryTab } from "@/components/LibraryTab";
import { AtsTab } from "@/components/AtsTab";
import { PreviewTab } from "@/components/PreviewTab";

type Tab = "edit" | "match" | "library" | "ats" | "preview";

export default function ResumeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const resume = useResumes((s) => s.resumes.find((r) => r.id === id));
  if (!resume) {
    return (
      <View style={{ padding: 16 }}>
        <Empty>This resume was deleted.</Empty>
      </View>
    );
  }
  return <Editor resume={resume} />;
}

function Editor({ resume }: { resume: Resume }) {
  const t = useTheme();
  const updateStore = useResumes((s) => s.update);
  const [tab, setTab] = useState<Tab>("edit");
  const update = useCallback((fn: (d: Resume) => void) => updateStore(resume.id, fn), [updateStore, resume.id]);

  const deferred = useDeferredValue(resume);
  const report = useMemo(() => analyzeResume(deferred), [deferred]);
  const keywords = useMemo(() => extractKeywords(deferred.job.posting, deferred.job.ignored), [deferred.job.posting, deferred.job.ignored]);

  const run = (p: Promise<unknown>) => p.catch((e) => notify("Something went wrong", String(e)));
  const exportMenu = () =>
    actionMenu("Share or export", [
      { label: "PDF", run: () => run(sharePdf(resume)) },
      { label: "Word (.docx)", run: () => run(shareDocx(resume)) },
      { label: "Markdown", run: () => run(shareMarkdown(resume)) },
      { label: "Copy as plain text", run: () => run(copyPlainText(resume).then(() => notify("Copied", "Paste it into any application form."))) },
      ...(hasShareLinks ? [{ label: "Share read-only link", run: () => run(shareResumeLink(resume)) }] : []),
      {
        label: "Duplicate this version",
        run: () => {
          const newId = useResumes.getState().duplicate(resume.id);
          if (newId) router.replace(`/resume/${newId}`);
        },
      },
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          title: resume.label || "Resume",
          headerRight: () => <HeaderButton symbol="square.and.arrow.up" fallback="Share" label="Share or export" onPress={exportMenu} />,
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
        <View style={{ paddingHorizontal: 12, paddingVertical: 8, backgroundColor: t.surface, borderBottomColor: t.border, borderBottomWidth: 1 }}>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { id: "edit", label: "Edit" },
              { id: "match", label: report.match ? `Match ${report.match.score}` : "Match" },
              { id: "library", label: "Library" },
              { id: "ats", label: `ATS ${report.score}` },
              { id: "preview", label: "View" },
            ]}
          />
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 80 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {tab === "edit" && <EditTab resume={resume} update={update} keywords={keywords} />}
          {tab === "match" && <MatchTab resume={resume} update={update} match={report.match} />}
          {tab === "library" && <LibraryTab resume={resume} update={update} keywords={keywords} />}
          {tab === "ats" && <AtsTab report={report} hasPosting={!!resume.job.posting.trim()} />}
          {tab === "preview" && <PreviewTab resume={resume} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}
