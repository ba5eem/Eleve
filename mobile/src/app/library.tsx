import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { librarySize, newCredential, newRole, roleLabel, sortRoles, type Achievement } from "@shared/engine/career.ts";
import { addAchievement, addSkills, removeAchievement, removeSkill, updateAchievement, type Target } from "@shared/engine/library-ops.ts";
import { useCareer } from "@/state/stores";
import { confirm } from "@/components/menu";
import { Button, Card, Chip, Field, H, IconButton, Row, T, useTheme } from "@/components/ui";

/** Career library: canonical facts reused by every application. */
export default function LibraryScreen() {
  const lib = useCareer((s) => s.library);
  const setLibrary = useCareer((s) => s.setLibrary);
  const [adding, setAdding] = useState(false);
  const [role, setRole] = useState({ title: "", company: "", start: "", end: "", bullets: "" });
  const [skill, setSkill] = useState("");
  const size = librarySize(lib);
  const p = lib.profile;
  const t = useTheme();
  const setProfile = (k: "name" | "email" | "phone" | "location", v: string) => setLibrary((l) => ({ ...l, profile: { ...l.profile, [k]: v } }));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 80 }}>
        <T muted>
          Your work history, kept in one place and reused for every application.
          {size.roles + size.achievements + size.skills > 0 ? ` ${size.roles} role${size.roles === 1 ? "" : "s"} · ${size.achievements} achievement${size.achievements === 1 ? "" : "s"} · ${size.skills} skill${size.skills === 1 ? "" : "s"}` : ""}
        </T>
        <Button kind="primary" title="Paste a resume to import" onPress={() => router.push("/import")} />

        <Section title="Contact details">
          <T small style={{ color: t.good }}>🔒 Stored only on this iPhone. Your contact details are never sent to us or anyone else: Elevé has no server and no account. They only leave your phone when you export or share a resume yourself.</T>
          <Field label="Full name" value={p.name} onChangeText={(v) => setProfile("name", v)} />
          <Field label="Email" value={p.email} onChangeText={(v) => setProfile("email", v)} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Phone" value={p.phone} onChangeText={(v) => setProfile("phone", v)} keyboardType="phone-pad" />
          <Field label="Location" value={p.location} onChangeText={(v) => setProfile("location", v)} />
          <Field label="Links (one per line)" multiline autoCapitalize="none" value={p.links.join("\n")} onChangeText={(v) => setLibrary((l) => ({ ...l, profile: { ...l.profile, links: v.split("\n").map((x) => x.trim()).filter(Boolean) } }))} />
        </Section>

        <Section title="Experience">
          {lib.roles.map((r) => (
            <Card key={r.id} style={{ gap: 8 }}>
              <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: "600" }}>{roleLabel(r)}</T>
                  <T muted small>{[r.start, r.end].filter(Boolean).join(" – ")}</T>
                </View>
                <IconButton icon="✕" label={`Delete ${roleLabel(r)}`} onPress={() => confirm(`Delete ${roleLabel(r)}?`, "Applications you already made keep their copy.", "Delete", () => setLibrary((l) => ({ ...l, roles: l.roles.filter((x) => x.id !== r.id) })))} />
              </Row>
              <Achievements items={r.achievements} target={{ kind: "role", id: r.id }} />
            </Card>
          ))}
          {adding ? (
            <Card style={{ gap: 8 }}>
              <Field label="Job title" value={role.title} onChangeText={(v) => setRole({ ...role, title: v })} />
              <Field label="Company" value={role.company} onChangeText={(v) => setRole({ ...role, company: v })} />
              <Row>
                <Field label="Start" value={role.start} onChangeText={(v) => setRole({ ...role, start: v })} placeholder="Mar 2021" style={{ flex: 1 }} />
                <Field label="End" value={role.end} onChangeText={(v) => setRole({ ...role, end: v })} placeholder="Present" style={{ flex: 1 }} />
              </Row>
              <Field label="What did you do there? One achievement per line" multiline value={role.bullets} onChangeText={(v) => setRole({ ...role, bullets: v })} style={{ minHeight: 100 }} />
              <Button
                kind="primary"
                title="Add role"
                disabled={!role.title.trim() && !role.company.trim()}
                onPress={() => {
                  setLibrary((l) => ({ ...l, roles: sortRoles([...l.roles, newRole(role, role.bullets.split("\n"), "manual")]) }));
                  setRole({ title: "", company: "", start: "", end: "", bullets: "" });
                  setAdding(false);
                }}
              />
            </Card>
          ) : (
            <Button title="+ Add a role" onPress={() => setAdding(true)} />
          )}
        </Section>

        {lib.projects.length > 0 && (
          <Section title="Projects">
            {lib.projects.map((pr) => (
              <Card key={pr.id} style={{ gap: 6 }}>
                <T style={{ fontWeight: "600" }}>{pr.name}</T>
                {!!pr.description && <T muted small>{pr.description}</T>}
                <Achievements items={pr.achievements} target={{ kind: "project", id: pr.id }} />
              </Card>
            ))}
          </Section>
        )}

        {lib.loose.length > 0 && (
          <Section title="Other achievements">
            <Card>
              <Achievements items={lib.loose} target={{ kind: "loose" }} />
            </Card>
          </Section>
        )}

        <Section title="Skills">
          <Row wrap>
            {lib.skills.map((s) => (
              <Chip key={s} label={s} right="✕" onPress={() => setLibrary((l) => removeSkill(l, s))} />
            ))}
          </Row>
          <Row>
            <Field value={skill} onChangeText={setSkill} placeholder="Add skills, separated by commas" style={{ flex: 1 }} accessibilityLabel="Add skills" onSubmitEditing={() => { setLibrary((l) => addSkills(l, skill.split(","))); setSkill(""); }} />
            <Button title="Add" disabled={!skill.trim()} onPress={() => { setLibrary((l) => addSkills(l, skill.split(","))); setSkill(""); }} />
          </Row>
        </Section>

        <Section title="Education and certifications">
          {lib.credentials.map((c, i) => (
            <Card key={c.id} style={{ gap: 6 }}>
              <Field label={c.kind === "education" ? "Degree" : "Certification"} value={c.title} onChangeText={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, title: v } : x)) }))} />
              <Row>
                <Field label={c.kind === "education" ? "School" : "Issuer"} value={c.org} style={{ flex: 1 }} onChangeText={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, org: v } : x)) }))} />
                <Field label="Year" value={c.year} style={{ width: 80 }} onChangeText={(v) => setLibrary((l) => ({ ...l, credentials: l.credentials.map((x, j) => (j === i ? { ...x, year: v } : x)) }))} />
              </Row>
              <Button small kind="danger" title="Delete" onPress={() => setLibrary((l) => ({ ...l, credentials: l.credentials.filter((x) => x.id !== c.id) }))} />
            </Card>
          ))}
          <Row>
            <Button small title="+ Education" onPress={() => setLibrary((l) => ({ ...l, credentials: [...l.credentials, newCredential("education", "")] }))} />
            <Button small title="+ Certification" onPress={() => setLibrary((l) => ({ ...l, credentials: [...l.credentials, newCredential("certification", "")] }))} />
          </Row>
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <H style={{ fontSize: 18 }}>{title}</H>
      {children}
    </View>
  );
}

function Achievements({ items, target }: { items: Achievement[]; target: Target }) {
  const t = useTheme();
  const setLibrary = useCareer((s) => s.setLibrary);
  const [text, setText] = useState("");
  return (
    <View style={{ gap: 6 }}>
      {items.map((a) => (
        <Row key={a.id} style={{ alignItems: "flex-start" }}>
          <View style={{ flex: 1 }}>
            <Field multiline value={a.text} onChangeText={(v) => setLibrary((l) => updateAchievement(l, a.id, v))} accessibilityLabel="Achievement" />
            {a.usedIn.length > 0 && <T muted small style={{ color: t.muted }}>Used in {a.usedIn.length} application{a.usedIn.length > 1 ? "s" : ""}</T>}
          </View>
          <IconButton icon="✕" label="Delete achievement" onPress={() => setLibrary((l) => removeAchievement(l, a.id))} />
        </Row>
      ))}
      <Row>
        <Field value={text} onChangeText={setText} placeholder="Add an achievement" style={{ flex: 1 }} accessibilityLabel="New achievement" />
        <Button small title="Add" disabled={!text.trim()} onPress={() => { setLibrary((l) => addAchievement(l, target, text, "manual").library); setText(""); }} />
      </Row>
    </View>
  );
}
