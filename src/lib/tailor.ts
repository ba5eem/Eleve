import type { Resume } from "./types.ts";
import { cloneResume, uid } from "./resume.ts";
import { containsAny, extractKeywords, keywordHits, type Keyword } from "./keywords.ts";

export interface TailorOptions {
  /** Missing keywords the user confirmed they have; added to skills. */
  addKeywords: string[];
  reorderSkills: boolean;
  reorderBullets: boolean;
  useJobTitleAsHeadline: boolean;
  asNewVersion: boolean;
}

export const TARGET_GROUP = "Key Skills";

/** Stable sort: highest score first, original order for ties. */
function sortByScore<T>(items: T[], score: (t: T) => number): T[] {
  return items
    .map((item, i) => ({ item, i, s: score(item) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.item);
}

/**
 * One-click tailoring: surface the most relevant skills and bullets first,
 * optionally add confirmed keywords, and align the headline with the job.
 * Nothing is invented: only reordering plus keywords the user ticked.
 */
export function tailorResume(src: Resume, opts: TailorOptions): Resume {
  const keywords: Keyword[] = extractKeywords(src.job.posting, src.job.ignored);
  const label = [src.job.title, src.job.company].filter(Boolean).join(" – ") || `${src.label} (tailored)`;
  const r = opts.asNewVersion ? cloneResume(src, label) : structuredClone(src);
  r.updatedAt = Date.now();

  if (opts.addKeywords.length) {
    const existing = r.skills.flatMap((g) => g.items.map((i) => i.toLowerCase()));
    const fresh = opts.addKeywords.filter((k) => !existing.includes(k.toLowerCase()));
    if (fresh.length) {
      let group = r.skills.find((g) => g.name === TARGET_GROUP);
      if (!group) {
        group = { id: uid(), name: TARGET_GROUP, items: [] };
        r.skills.unshift(group);
      }
      group.items.push(...fresh);
    }
  }

  if (opts.reorderSkills) {
    const kwScore = (item: string) => {
      const lower = item.toLowerCase();
      const k = keywords.find((kw) => containsAny(lower, kw.aliases));
      return k ? k.weight : 0;
    };
    r.skills = r.skills.map((g) => ({ ...g, items: sortByScore(g.items, kwScore) }));
    r.skills = sortByScore(r.skills, (g) => g.items.reduce((s, i) => s + kwScore(i), 0) / Math.max(g.items.length, 1));
  }

  if (opts.reorderBullets) {
    r.experience = r.experience.map((e) => ({
      ...e,
      bullets: sortByScore(e.bullets, (b) => keywordHits(b, keywords)),
    }));
  }

  if (opts.useJobTitleAsHeadline && src.job.title.trim()) {
    r.basics.headline = src.job.title.replace(/\s*\((remote|hybrid|on-?site)\)\s*$/i, "").trim();
  }

  return r;
}
