import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Resume } from "@shared/types.ts";
import { uid } from "@shared/resume.ts";
import { containsAny, type Keyword } from "@shared/keywords.ts";
import { useLibrary } from "@/state/library";
import { actionMenu, confirm, notify } from "./menu";
import { Button, Card, Chip, Field, H, IconButton, Row, T, useTheme } from "./ui";

type Update = (fn: (d: Resume) => void) => void;

function move<T>(arr: T[], from: number, to: number) {
  if (to < 0 || to >= arr.length) return;
  const [x] = arr.splice(from, 1);
  arr.splice(to, 0, x);
}

function Section({ title, right, children, startOpen = true }: { title: string; right?: React.ReactNode; children: React.ReactNode; startOpen?: boolean }) {
  const t = useTheme();
  const [open, setOpen] = useState(startOpen);
  return (
    <Card style={{ gap: 12 }}>
      <Row>
        <Pressable onPress={() => setOpen((o) => !o)} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ color: t.muted, transform: [{ rotate: open ? "90deg" : "0deg" }] }}>▸</Text>
          <H>{title}</H>
        </Pressable>
        {open && right}
      </Row>
      {open && children}
    </Card>
  );
}

function Hits({ text, keywords }: { text: string; keywords: Keyword[] }) {
  const t = useTheme();
  if (!keywords.length || !text.trim()) return null;
  const lower = text.toLowerCase();
  const hits = keywords.filter((k) => containsAny(lower, k.aliases)).map((k) => k.term);
  if (!hits.length) return null;
  return <Text style={{ color: t.good, fontSize: 12 }}>✓ {hits.join(", ")}</Text>;
}

const saveSnippet = (kind: "summary" | "bullet", text: string, ctx: string) => {
  if (!text.trim()) return notify("Nothing to save yet");
  notify(useLibrary.getState().save(kind, text, ctx) ? "Saved to your library" : "Already in your library");
};

function Bullets({ items, onChange, keywords, context }: { items: string[]; onChange: (fn: (a: string[]) => void) => void; keywords: Keyword[]; context?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {items.map((b, i) => (
        <View key={i} style={{ gap: 4 }}>
          <Field multiline value={b} placeholder="Built X using Y, resulting in Z (add a number)" onChangeText={(v) => onChange((a) => void (a[i] = v))} />
          <Row>
            <View style={{ flex: 1 }}>
              <Hits text={b} keywords={keywords} />
            </View>
            {context !== undefined && <IconButton icon="☆" label="Save to library" color={t.accent} onPress={() => saveSnippet("bullet", b, context)} />}
            <IconButton icon="↑" label="Move up" onPress={() => onChange((a) => move(a, i, i - 1))} />
            <IconButton icon="↓" label="Move down" onPress={() => onChange((a) => move(a, i, i + 1))} />
            <IconButton icon="✕" label="Delete bullet" color={t.bad} onPress={() => onChange((a) => void a.splice(i, 1))} />
          </Row>
        </View>
      ))}
      <Button small kind="ghost" title="+ Add bullet" style={{ alignSelf: "flex-start" }} onPress={() => onChange((a) => void a.push(""))} />
    </View>
  );
}

export function EditTab({ resume: r, update, keywords }: { resume: Resume; update: Update; keywords: Keyword[] }) {
  const t = useTheme();
  const [skillDraft, setSkillDraft] = useState<Record<string, string>>({});
  const setB = (k: keyof Resume["basics"]) => (v: string) => update((d) => void ((d.basics as unknown as Record<string, string>)[k] = v));
  const isKw = (s: string) => keywords.some((k) => containsAny(s.toLowerCase(), k.aliases));

  return (
    <View style={{ gap: 14 }}>
      <Field label="Version name" value={r.label} onChangeText={(v) => update((d) => void (d.label = v))} />

      <Section title="Contact & headline" startOpen={!r.basics.name}>
        <Field label="Full name" value={r.basics.name} onChangeText={setB("name")} textContentType="name" />
        <Field label="Headline" value={r.basics.headline} onChangeText={setB("headline")} placeholder="Senior Full-Stack Engineer" />
        <Field label="Email" value={r.basics.email} onChangeText={setB("email")} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
        <Field label="Phone" value={r.basics.phone} onChangeText={setB("phone")} keyboardType="phone-pad" textContentType="telephoneNumber" />
        <Field label="Location" value={r.basics.location} onChangeText={setB("location")} />
        <Field
          label="Links (comma separated)"
          autoCapitalize="none"
          value={r.basics.links.join(", ")}
          onChangeText={(v) => update((d) => void (d.basics.links = v.split(",").map((x) => x.trim()).filter(Boolean)))}
        />
      </Section>

      <Section title="Summary" right={<Button small kind="ghost" title="☆ Save" onPress={() => saveSnippet("summary", r.basics.summary, r.label)} />}>
        <Field multiline value={r.basics.summary} onChangeText={setB("summary")} placeholder="2-3 sentences: title, years of experience, core stack." />
        <Hits text={r.basics.summary} keywords={keywords} />
      </Section>

      <Section
        title={`Experience (${r.experience.length})`}
        right={<Button small kind="ghost" title="+ Add" onPress={() => update((d) => void d.experience.unshift({ id: uid(), company: "", role: "", location: "", start: "", end: "Present", bullets: [""] }))} />}
      >
        {r.experience.map((e, i) => (
          <View key={e.id} style={{ gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: t.border, paddingTop: i ? 14 : 0 }}>
            <Row>
              <T style={{ flex: 1, fontWeight: "600" }} numberOfLines={1}>
                {e.role || "New position"}
                {e.company ? ` · ${e.company}` : ""}
              </T>
              <IconButton icon="↑" label="Move position up" onPress={() => update((d) => move(d.experience, i, i - 1))} />
              <IconButton icon="↓" label="Move position down" onPress={() => update((d) => move(d.experience, i, i + 1))} />
              <IconButton icon="✕" label="Delete position" color={t.bad} onPress={() => confirm("Delete this position?", e.role || "", "Delete", () => update((d) => void d.experience.splice(i, 1)))} />
            </Row>
            <Field label="Role" value={e.role} onChangeText={(v) => update((d) => void (d.experience[i].role = v))} />
            <Field label="Company" value={e.company} onChangeText={(v) => update((d) => void (d.experience[i].company = v))} />
            <Row>
              <Field label="Start" style={{ flex: 1 }} value={e.start} placeholder="Mar 2022" onChangeText={(v) => update((d) => void (d.experience[i].start = v))} />
              <Field label="End" style={{ flex: 1 }} value={e.end} placeholder="Present" onChangeText={(v) => update((d) => void (d.experience[i].end = v))} />
            </Row>
            <Field label="Location" value={e.location} onChangeText={(v) => update((d) => void (d.experience[i].location = v))} />
            <T small muted>Achievements</T>
            <Bullets items={e.bullets} keywords={keywords} context={[e.company, e.role].filter(Boolean).join(" – ")} onChange={(fn) => update((d) => fn(d.experience[i].bullets))} />
          </View>
        ))}
      </Section>

      <Section title="Skills" right={<Button small kind="ghost" title="+ Group" onPress={() => update((d) => void d.skills.push({ id: uid(), name: "New group", items: [] }))} />}>
        <T small muted>Tap a skill to move or remove it. Green skills match the job posting.</T>
        {r.skills.map((g, gi) => (
          <View key={g.id} style={{ gap: 8 }}>
            <Row>
              <Field style={{ flex: 1 }} value={g.name} onChangeText={(v) => update((d) => void (d.skills[gi].name = v))} placeholder="Group name" />
              <IconButton icon="↑" label="Move group up" onPress={() => update((d) => move(d.skills, gi, gi - 1))} />
              <IconButton icon="✕" label="Delete group" color={t.bad} onPress={() => confirm(`Delete “${g.name}”?`, "Its skills will be removed.", "Delete", () => update((d) => void d.skills.splice(gi, 1)))} />
            </Row>
            <Row wrap>
              {g.items.map((item, i) => (
                <Chip
                  key={`${item}-${i}`}
                  label={item}
                  tone={isKw(item) ? "good" : "neutral"}
                  onPress={() =>
                    actionMenu(item, [
                      { label: "Move to front", run: () => update((d) => move(d.skills[gi].items, i, 0)) },
                      ...r.skills
                        .filter((o) => o.id !== g.id)
                        .map((o) => ({
                          label: `Move to “${o.name}”`,
                          run: () =>
                            update((d) => {
                              const [x] = d.skills[gi].items.splice(i, 1);
                              d.skills.find((z) => z.id === o.id)!.items.push(x);
                            }),
                        })),
                      { label: "Remove", destructive: true, run: () => update((d) => void d.skills[gi].items.splice(i, 1)) },
                    ])
                  }
                />
              ))}
            </Row>
            <Field
              placeholder="Add skills (comma separated), then return"
              value={skillDraft[g.id] ?? ""}
              onChangeText={(v) => setSkillDraft((s) => ({ ...s, [g.id]: v }))}
              returnKeyType="done"
              onSubmitEditing={() => {
                const parts = (skillDraft[g.id] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
                update((d) => {
                  const all = new Set(d.skills.flatMap((z) => z.items.map((x) => x.toLowerCase())));
                  parts.forEach((p) => !all.has(p.toLowerCase()) && d.skills[gi].items.push(p));
                });
                setSkillDraft((s) => ({ ...s, [g.id]: "" }));
              }}
            />
          </View>
        ))}
      </Section>

      <Section title="Education" right={<Button small kind="ghost" title="+ Add" onPress={() => update((d) => void d.education.push({ id: uid(), school: "", degree: "", year: "" }))} />}>
        {r.education.map((e, i) => (
          <View key={e.id} style={{ gap: 8 }}>
            <Row>
              <Field style={{ flex: 1 }} label="Degree / program" value={e.degree} onChangeText={(v) => update((d) => void (d.education[i].degree = v))} />
              <IconButton icon="✕" label="Delete education" color={t.bad} onPress={() => update((d) => void d.education.splice(i, 1))} />
            </Row>
            <Row>
              <Field style={{ flex: 2 }} label="School" value={e.school} onChangeText={(v) => update((d) => void (d.education[i].school = v))} />
              <Field style={{ flex: 1 }} label="Year" value={e.year} keyboardType="number-pad" onChangeText={(v) => update((d) => void (d.education[i].year = v))} />
            </Row>
          </View>
        ))}
      </Section>

      <Section
        title="Extra sections"
        startOpen={r.sections.length > 0}
        right={<Button small kind="ghost" title="+ Add" onPress={() => update((d) => void d.sections.push({ id: uid(), title: "Certifications", items: [""] }))} />}
      >
        {r.sections.map((sec, i) => (
          <View key={sec.id} style={{ gap: 8 }}>
            <Row>
              <Field style={{ flex: 1 }} label="Section title" value={sec.title} onChangeText={(v) => update((d) => void (d.sections[i].title = v))} />
              <IconButton icon="✕" label="Delete section" color={t.bad} onPress={() => update((d) => void d.sections.splice(i, 1))} />
            </Row>
            <Bullets items={sec.items} keywords={keywords} onChange={(fn) => update((d) => fn(d.sections[i].items))} />
          </View>
        ))}
      </Section>
    </View>
  );
}
