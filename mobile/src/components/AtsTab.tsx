import { View } from "react-native";
import type { AtsReport, CheckStatus } from "@shared/ats.ts";
import { Card, H, Row, Score, T, useTheme } from "./ui";

export function AtsTab({ report, hasPosting }: { report: AtsReport; hasPosting: boolean }) {
  const t = useTheme();
  const icon: Record<CheckStatus, [string, string, string]> = {
    pass: ["✓", t.goodSoft, t.good],
    warn: ["!", t.warnSoft, t.warn],
    fail: ["✕", t.badSoft, t.bad],
  };
  const categories = [...new Set(report.checks.map((c) => c.category))];
  return (
    <View style={{ gap: 14 }}>
      <Card>
        <Row style={{ gap: 14 }}>
          <Score big value={report.score} />
          <View style={{ flex: 1, gap: 2 }}>
            <H>{report.grade}</H>
            <T muted small>
              {report.stats.words} words · {report.stats.bullets} bullets · {report.stats.quantified} with numbers
            </T>
            {!hasPosting && <T small style={{ color: t.warn }}>Add a job posting in Match to include keyword scoring.</T>}
          </View>
        </Row>
      </Card>
      {categories.map((cat) => (
        <Card key={cat} style={{ gap: 12 }}>
          <H>{cat}</H>
          {report.checks
            .filter((c) => c.category === cat)
            .map((c) => {
              const [glyph, bg, fg] = icon[c.status];
              return (
                <Row key={c.id} style={{ alignItems: "flex-start", gap: 10 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: bg, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
                    <T small style={{ color: fg, fontWeight: "700" }}>{glyph}</T>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Row>
                      <T style={{ flex: 1, fontWeight: "600" }}>{c.label}</T>
                      <T muted small>{c.points}/{c.max}</T>
                    </Row>
                    <T muted small>{c.detail}</T>
                    {c.tip && <T small>→ {c.tip}</T>}
                  </View>
                </Row>
              );
            })}
        </Card>
      ))}
      <T muted small>A heuristic modeled on common ATS and recruiter screening. Treat it as a checklist, not a guarantee.</T>
    </View>
  );
}
