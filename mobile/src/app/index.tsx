import { useMemo } from "react";
import { FlatList, Pressable, View } from "react-native";
import { actionMenu, confirm, notify } from "@/components/menu";
import { Stack, router } from "expo-router";
import { analyzeResume } from "@shared/ats.ts";
import type { Resume } from "@shared/types.ts";
import { useResumes } from "@/state/resumes";
import { importBackup, shareBackup, sharePdf } from "@/lib/export";
import { Button, Card, H, IconButton, Row, Score, T, useTheme } from "@/components/ui";

function timeAgo(ts: number) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return new Date(ts).toLocaleDateString();
}

export default function Home() {
  const t = useTheme();
  const { resumes, create, duplicate, remove } = useResumes();
  const sorted = useMemo(() => [...resumes].sort((a, b) => b.updatedAt - a.updatedAt), [resumes]);
  const reports = useMemo(() => new Map(resumes.map((r) => [r.id, analyzeResume(r)])), [resumes]);

  const more = () =>
    actionMenu("Backup", [
      { label: "Back up everything", run: () => shareBackup().catch((e) => notify("Backup failed", String(e))) },
      {
        label: "Restore from a backup file",
        run: () =>
          importBackup()
            .then((msg) => msg && notify("Restored", msg))
            .catch((e) => notify("Couldn't read that file", String(e))),
      },
    ]);

  const openMenu = (r: Resume) =>
    actionMenu(r.label, [
      { label: "Share PDF", run: () => sharePdf(r).catch((e) => notify("Export failed", String(e))) },
      { label: "Duplicate", run: () => { const id = duplicate(r.id); if (id) router.push(`/resume/${id}`); } },
      {
        label: "Delete",
        destructive: true,
        run: () => confirm(`Delete “${r.label}”?`, "This can't be undone.", "Delete", () => remove(r.id)),
      },
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Row style={{ gap: 2 }}>
              <IconButton icon="☆" label="Content library" color={t.accent} onPress={() => router.push("/library")} />
              <IconButton icon="⋯" label="Backup" color={t.accent} onPress={more} />
            </Row>
          ),
        }}
      />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 120 }}
        data={sorted}
        keyExtractor={(r) => r.id}
        ListFooterComponent={
          <T muted small style={{ textAlign: "center", marginTop: 12 }}>
            Elevé is free and private. No ads, no in-app purchases, no account, no data collected.
          </T>
        }
        ListHeaderComponent={
          <T muted style={{ marginBottom: 4 }}>
            Keep a master resume, then make a tailored copy for each job. Long-press a resume for more options.
          </T>
        }
        renderItem={({ item: r }) => {
          const rep = reports.get(r.id)!;
          return (
            <Pressable onPress={() => router.push(`/resume/${r.id}`)} onLongPress={() => openMenu(r)}>
              {({ pressed }) => (
                <Card style={{ opacity: pressed ? 0.8 : 1 }}>
                  <Row style={{ alignItems: "flex-start" }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <H>{r.label}</H>
                      <T muted small numberOfLines={1}>
                        {r.job.title || r.job.company ? [r.job.title, r.job.company].filter(Boolean).join(" @ ") : "No target job yet"}
                      </T>
                      <T muted small>Edited {timeAgo(r.updatedAt)}</T>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <Score label="ATS" value={rep.score} />
                      {rep.match && <Score label="Match" value={rep.match.score} />}
                    </View>
                  </Row>
                  <Row style={{ marginTop: 12 }}>
                    <Button small title="Share PDF" onPress={() => sharePdf(r).catch((e) => notify("Export failed", String(e)))} />
                    <Button small kind="ghost" title="More" onPress={() => openMenu(r)} />
                  </Row>
                </Card>
              )}
            </Pressable>
          );
        }}
      />
      <View style={{ position: "absolute", left: 16, right: 16, bottom: 32 }}>
        <Button kind="primary" title="+ New resume" onPress={() => router.push(`/resume/${create()}`)} />
      </View>
    </>
  );
}
