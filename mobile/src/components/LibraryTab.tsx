import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import type { Resume, SnippetKind } from "@shared/types.ts";
import type { Keyword } from "@shared/keywords.ts";
import { KIND_LABEL, rankSnippets } from "@shared/snippets.ts";
import { TARGET_GROUP } from "@shared/tailor.ts";
import { uid } from "@shared/resume.ts";
import { useLibrary } from "@/state/library";
import { actionMenu, notify } from "./menu";
import { Button, Card, Empty, Field, H, Row, Segmented, T, useTheme } from "./ui";

type Update = (fn: (d: Resume) => void) => void;
const KINDS: SnippetKind[] = ["summary", "bullet", "headline", "skill"];
const SHORT: Record<SnippetKind, string> = { summary: "Summary", bullet: "Bullets", headline: "Titles", skill: "Skills" };

function apply(update: Update, kind: SnippetKind, text: string, expIndex: number): string {
  let msg = "";
  update((d) => {
    if (kind === "summary") {
      if (d.basics.summary.trim()) useLibrary.getState().save("summary", d.basics.summary, d.label);
      d.basics.summary = text;
      msg = "Summary swapped. The old one is saved in your library.";
    } else if (kind === "headline") {
      d.basics.headline = text;
      msg = "Headline updated.";
    } else if (kind === "bullet") {
      const e = d.experience[expIndex];
      if (!e) return void (msg = "Add a position first.");
      const empty = e.bullets.findIndex((b) => !b.trim());
      if (empty >= 0) e.bullets[empty] = text;
      else e.bullets.push(text);
      msg = `Added to ${e.company || e.role || "position"}.`;
    } else {
      if (d.skills.some((g) => g.items.some((i) => i.toLowerCase() === text.toLowerCase()))) return void (msg = "Already in your skills.");
      let g = d.skills[0];
      if (!g) {
        g = { id: uid(), name: TARGET_GROUP, items: [] };
        d.skills.push(g);
      }
      g.items.push(text);
      msg = `Added “${text}” to skills.`;
    }
  });
  return msg;
}

export function LibraryTab({ resume: r, update, keywords }: { resume: Resume; update: Update; keywords: Keyword[] }) {
  const t = useTheme();
  const { snippets, harvest, markUsed } = useLibrary();
  const [kind, setKind] = useState<SnippetKind>("summary");
  const [query, setQuery] = useState("");

  const ranked = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rankSnippets(
      snippets.filter((s) => s.kind === kind && (!q || `${s.text} ${s.context}`.toLowerCase().includes(q))),
      keywords,
    );
  }, [snippets, kind, query, keywords]);
  const inResume = useMemo(
    () => new Set([r.basics.summary, r.basics.headline, ...r.experience.flatMap((e) => e.bullets), ...r.skills.flatMap((g) => g.items)].map((x) => x.trim().toLowerCase())),
    [r],
  );

  const use = (id: string, k: SnippetKind, text: string) => {
    const done = (i: number) => {
      notify(apply(update, k, text, i));
      markUsed(id);
    };
    if (k === "bullet" && r.experience.length > 1) {
      actionMenu("Add to which position?", r.experience.map((e, i) => ({ label: [e.role, e.company].filter(Boolean).join(" · ") || `Position ${i + 1}`, run: () => done(i) })));
    } else done(0);
  };

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 10 }}>
        <H>Content library</H>
        <T muted small>{keywords.length ? "Ranked by how well each piece matches this job." : "Paste a job posting in Match to rank these by fit."}</T>
        <Row>
          <Button small title="Save all from resume" onPress={() => {
            const n = harvest(r);
            notify(n ? `Saved ${n} new item${n > 1 ? "s" : ""}` : "Everything here is already saved");
          }} />
          <Button small kind="ghost" title="Manage" onPress={() => router.push("/library")} />
        </Row>
        <Segmented value={kind} onChange={setKind} options={KINDS.map((k) => ({ id: k, label: `${SHORT[k]} ${snippets.filter((s) => s.kind === k).length}` }))} />
        <Field placeholder="Search…" value={query} onChangeText={setQuery} />
      </Card>

      {!ranked.length ? (
        <Empty>
          {snippets.some((s) => s.kind === kind) ? "Nothing matches." : `No ${KIND_LABEL[kind].toLowerCase()} yet. Tap ☆ next to your summary or a bullet, or “Save all from resume”.`}
        </Empty>
      ) : (
        ranked.map(({ snippet: sn, hits }) => {
          const used = inResume.has(sn.text.trim().toLowerCase());
          return (
            <Card key={sn.id} style={{ gap: 8 }}>
              <T>{sn.text}</T>
              {keywords.length > 0 && (
                <T small style={{ color: hits.length ? t.good : t.muted }}>
                  {hits.length ? `✓ ${hits.length} match${hits.length > 1 ? "es" : ""}: ${hits.slice(0, 6).join(", ")}` : "No keywords from this posting"}
                </T>
              )}
              <Row>
                <T muted small style={{ flex: 1 }} numberOfLines={1}>
                  {sn.context}
                </T>
                {used ? <T muted small>In resume</T> : <Button small kind="primary" title={kind === "summary" || kind === "headline" ? "Use" : "Add"} onPress={() => use(sn.id, sn.kind, sn.text)} />}
              </Row>
            </Card>
          );
        })
      )}
    </View>
  );
}
