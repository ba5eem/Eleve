import { useMemo } from "react";
import { FlatList, Pressable, View } from "react-native";
import { router } from "expo-router";
import { followUpHint, setStatus, statusSince, STATUSES, STEPS, stepIndex } from "@shared/engine/application.ts";
import { useApplications } from "@/state/stores";
import { actionMenu, confirm } from "@/components/menu";
import { Card, Empty, Row, T } from "@/components/ui";

export default function ApplicationsScreen() {
  const apps = useApplications((s) => s.apps);
  const update = useApplications((s) => s.update);
  const remove = useApplications((s) => s.remove);
  const sorted = useMemo(() => [...apps].sort((a, b) => b.updatedAt - a.updatedAt), [apps]);
  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 10 }}
      data={sorted}
      keyExtractor={(a) => a.id}
      ListEmptyComponent={<Empty>No applications yet. Paste a job description on the home screen to start one.</Empty>}
      renderItem={({ item: a }) => (
        <Pressable
          onPress={() => router.push(`/apply/${a.id}`)}
          onLongPress={() =>
            actionMenu(a.job.title || "Application", [
              ...STATUSES.map((s) => ({ label: `Mark as ${s.label}`, run: () => update(a.id, (x) => setStatus(x, s.id)) })),
              { label: "Delete", destructive: true, run: () => confirm("Delete this application?", "Your career library is not affected.", "Delete", () => remove(a.id)) },
            ])
          }
        >
          <Card>
            <Row style={{ justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: "600" }} numberOfLines={1}>{a.job.title || "Untitled role"}</T>
                <T muted small numberOfLines={1}>
                  {[a.job.company, stepIndex(a.step) < 4 ? `Step ${stepIndex(a.step) + 1} of ${STEPS.length}` : `${a.versions.length} saved version${a.versions.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                </T>
              </View>
              <T muted small>{STATUSES.find((s) => s.id === a.status)?.label}</T>
            </Row>
            {followUpHint(a) ? <T small style={{ marginTop: 4, opacity: 0.8 }}>{followUpHint(a)}</T> : statusSince(a) != null && a.status !== "draft" ? <T muted small style={{ marginTop: 4 }}>{`Since ${new Date(statusSince(a)!).toLocaleDateString()}`}</T> : null}
          </Card>
        </Pressable>
      )}
      ListFooterComponent={sorted.length ? <T muted small style={{ textAlign: "center", marginTop: 8 }}>Long-press an application to change its status.</T> : undefined}
    />
  );
}
