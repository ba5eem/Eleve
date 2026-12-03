import { Text, View } from "react-native";
import type { Resume } from "@shared/types.ts";
import { contactLine, dateRange } from "@shared/export/text.ts";
import { sharePdf } from "@/lib/export";
import { notify } from "./menu";
import { Button } from "./ui";

/** Paper-style preview, close to the exported PDF. */
export function PreviewTab({ resume: r }: { resume: Resume }) {
  const b = r.basics;
  const H2 = ({ children }: { children: string }) => (
    <Text style={{ marginTop: 14, marginBottom: 6, paddingBottom: 3, borderBottomWidth: 1, borderBottomColor: "#bbb", fontWeight: "700", fontSize: 12, letterSpacing: 1, color: "#222" }}>
      {children.toUpperCase()}
    </Text>
  );
  const P = ({ children, style }: { children: React.ReactNode; style?: object }) => <Text style={[{ color: "#111", fontSize: 12.5, lineHeight: 17 }, style]}>{children}</Text>;
  return (
    <View style={{ gap: 12 }}>
      <Button kind="primary" title="Share PDF" onPress={() => sharePdf(r).catch((e) => notify("Export failed", String(e)))} />
      <View style={{ backgroundColor: "#fff", borderRadius: 4, padding: 18, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 6, elevation: 2 }}>
        <Text style={{ fontSize: 22, fontWeight: "700", color: "#111" }}>{b.name || "Your Name"}</Text>
        {!!b.headline && <P style={{ fontSize: 14, color: "#555" }}>{b.headline}</P>}
        {!!contactLine(r) && <P style={{ fontSize: 11, color: "#555", marginTop: 2 }}>{contactLine(r)}</P>}
        {!!b.summary && (
          <>
            <H2>Summary</H2>
            <P>{b.summary}</P>
          </>
        )}
        {r.experience.length > 0 && <H2>Experience</H2>}
        {r.experience.map((e) => (
          <View key={e.id} style={{ marginBottom: 8 }}>
            <P style={{ fontWeight: "700" }}>{[e.role, e.company].filter(Boolean).join(", ")}</P>
            <P style={{ fontSize: 11, color: "#555", fontStyle: "italic" }}>{[dateRange(e.start, e.end), e.location].filter(Boolean).join(" | ")}</P>
            {e.bullets.filter((x) => x.trim()).map((x, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 6, marginTop: 2 }}>
                <P>•</P>
                <P style={{ flex: 1 }}>{x}</P>
              </View>
            ))}
          </View>
        ))}
        {r.skills.some((g) => g.items.length) && <H2>Skills</H2>}
        {r.skills.filter((g) => g.items.length).map((g) => (
          <P key={g.id}>
            {!!g.name && <Text style={{ fontWeight: "700" }}>{g.name}: </Text>}
            {g.items.join(", ")}
          </P>
        ))}
        {r.education.length > 0 && <H2>Education</H2>}
        {r.education.map((e) => (
          <P key={e.id}>{[e.degree, e.school, e.year].filter(Boolean).join(", ")}</P>
        ))}
        {r.sections.filter((x) => x.items.length).map((sec) => (
          <View key={sec.id}>
            <H2>{sec.title || "Additional"}</H2>
            {sec.items.map((x, i) => (
              <P key={i}>• {x}</P>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
