import { AMBIGUOUS_ALIASES, FAMILIES, SKILLS, type SkillDef } from "../skills-dictionary.ts";
import { aliasRegex } from "../keywords.ts";

/**
 * Skill normalization on top of the skills dictionary: "JS", "javascript"
 * and "JavaScript" are one skill; "Jenkins" and "GitHub Actions" are
 * different skills in the same family ("CI/CD").
 */

const byName = new Map(SKILLS.map((d) => [d.name.toLowerCase(), d]));
const byAlias = new Map<string, SkillDef>();
for (const d of SKILLS) for (const a of d.aliases) if (!byAlias.has(a)) byAlias.set(a, d);

const familiesOf = new Map<string, string[]>();
for (const [family, members] of Object.entries(FAMILIES)) {
  for (const m of members) familiesOf.set(m, [...(familiesOf.get(m) ?? []), family]);
}

/** Longest aliases first so "GitHub Actions" wins over "Git". */
const aliasList = SKILLS.flatMap((def) => def.aliases.filter((a) => !AMBIGUOUS_ALIASES.has(a)).map((alias) => ({ def, alias }))).sort(
  (a, b) => b.alias.length - a.alias.length,
);

export function skillDef(name: string): SkillDef | undefined {
  const k = name.trim().toLowerCase();
  return byName.get(k) ?? byAlias.get(k);
}

/** Canonical display name for a skill, e.g. "js" → "JavaScript". Unknown skills are returned trimmed. */
export function canonicalSkill(name: string): string {
  return skillDef(name)?.name ?? name.trim();
}

export function aliasesOf(name: string): string[] {
  return skillDef(name)?.aliases ?? [name.trim().toLowerCase()];
}

/** Canonical skills mentioned in free text (unambiguous aliases only). */
export function skillsIn(text: string): string[] {
  let lower = ` ${text.toLowerCase()} `;
  const found: string[] = [];
  for (const { def, alias } of aliasList) {
    const re = aliasRegex(alias);
    let m: RegExpExecArray | null;
    let hit = false;
    while ((m = re.exec(lower))) {
      hit = true;
      lower = lower.slice(0, m.index) + " ".repeat(m[0].length) + lower.slice(m.index + m[0].length);
      re.lastIndex = m.index + m[0].length;
    }
    if (hit && !found.includes(def.name)) found.push(def.name);
  }
  return found;
}

/** True when the text mentions the skill through any alias. */
export function mentions(text: string, skill: string): boolean {
  const lower = text.toLowerCase();
  return aliasesOf(skill).some((a) => aliasRegex(a).test(lower));
}

export function familiesFor(skill: string): string[] {
  return familiesOf.get(canonicalSkill(skill)) ?? [];
}

/** The family two skills share, if any. */
export function sharedFamily(a: string, b: string): string | null {
  const fb = familiesFor(b);
  return familiesFor(a).find((f) => fb.includes(f)) ?? null;
}

export function skillKind(name: string): SkillDef["kind"] | "unknown" {
  return skillDef(name)?.kind ?? "unknown";
}
