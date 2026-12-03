import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import type { Snippet, SnippetKind } from "@shared/types.ts";
import { KIND_LABEL } from "@shared/snippets.ts";
import { useLibrary } from "@/state/library";
import { useResumes } from "@/state/resumes";
import { actionMenu, confirm, notify } from "@/components/menu";
import { Button, Card, Empty, Field, H, Row, Segmented, T } from "@/components/ui";

const KINDS: SnippetKind[] = ["summary", "bullet", "headline", "skill"];

export default function LibraryScreen() {
  const { snippets, save, update, remove, harvest } = useLibrary();
  const resumes = useResumes((s) => s.resumes);
  const [kind, setKind] = useState<SnippetKind>("summary");
  const [draft, setDraft] = useState("");
  const [label, setLabel] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snippets.filter((s) => s.kind === kind && (!q || `${s.text} ${s.context}`.toLowerCase().includes(q))).sort((a, b) => b.updatedAt - a.updatedAt);
  }, [snippets, kind, query]);

  const add = () => {
    const parts = kind === "skill" ? draft.split(",") : [draft];
    const n = parts.filter((p) => save(kind, p.trim(), label.trim())).length;
    if (n) setDraft("");
    else notify("Already in your library");
  };

  const rowMenu = (sn: Snippet) =>
    actionMenu(sn.text.slice(0, 60), [
      { label: "Edit", run: () => setEditing(sn.id) },
      ...KINDS.filter((k) => k !== sn.kind).map((k) => ({ label: `Move to ${KIND_LABEL[k]}`, run: () => update(sn.id, { kind: k }) })),
      { label: "Delete", destructive: true, run: () => confirm("Delete from library?", "", "Delete", () => remove(sn.id)) },
    ]);

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 60 }}
      data={list}
      keyExtractor={(s) => s.id}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <T muted>Build up summaries, bullets and skills over time. In a resume's Library tab they're ranked against the job posting.</T>
          <Segmented value={kind} onChange={setKind} options={KINDS.map((k) => ({ id: k, label: { summary: "Summary", bullet: "Bullets", headline: "Titles", skill: "Skills" }[k] }))} />
          <Card style={{ gap: 8 }}>
            <H>New {KIND_LABEL[kind].replace(/s$/, "").toLowerCase()}</H>
            <Field
              multiline={kind === "summary" || kind === "bullet"}
              value={draft}
              onChangeText={setDraft}
              placeholder={kind === "skill" ? "Kubernetes, Terraform (comma separated)" : kind === "headline" ? "Senior Full-Stack Engineer" : "Write it once, reuse it forever…"}
            />
            <Field value={label} onChangeText={setLabel} placeholder="Label (optional), e.g. “DevOps roles”" />
            <Button kind="primary" title="Save" disabled={!draft.trim()} onPress={add} />
          </Card>
          <Row>
            <Button
              small
              title="Collect from all resumes"
              onPress={() => {
                const n = resumes.reduce((sum, r) => sum + harvest(r), 0);
                notify(n ? `Saved ${n} item${n > 1 ? "s" : ""}` : "Everything is already in your library");
              }}
            />
          </Row>
          <Field placeholder="Search…" value={query} onChangeText={setQuery} />
          {!list.length && <Empty>{snippets.some((s) => s.kind === kind) ? "Nothing matches." : "Nothing saved here yet."}</Empty>}
        </View>
      }
      renderItem={({ item: sn }) => (
        <Card style={{ gap: 6 }}>
          {editing === sn.id ? (
            <>
              <Field multiline autoFocus value={sn.text} onChangeText={(text) => update(sn.id, { text })} />
              <Field value={sn.context} onChangeText={(context) => update(sn.id, { context })} placeholder="Label" />
              <Button small title="Done" onPress={() => setEditing(null)} style={{ alignSelf: "flex-end" }} />
            </>
          ) : (
            <>
              <T>{sn.text}</T>
              <Row>
                <T muted small style={{ flex: 1 }} numberOfLines={1}>
                  {[sn.context, sn.usedCount ? `used ${sn.usedCount}×` : ""].filter(Boolean).join(" · ")}
                </T>
                <Button small kind="ghost" title="Edit" onPress={() => setEditing(sn.id)} />
                <Button small kind="ghost" title="⋯" onPress={() => rowMenu(sn)} />
              </Row>
            </>
          )}
        </Card>
      )}
    />
  );
}
