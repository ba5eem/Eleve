import { findBullet, type Alts, type Doc } from "./doc.ts";

/* A line's options in a document, as data: the web draws them as a popover or sheet, the iPhone as a sheet. */

export interface MenuEntry {
  action: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  danger?: boolean;
}

/** A run of entries, with an optional heading. Sections are separated by a rule. */
export interface MenuSection {
  label?: string;
  entries: MenuEntry[];
}

/** The options for a line in a document: edit, replace, move, move to another group, remove. */
export function docMenu(doc: Doc, id: string, alts: Alts): MenuSection[] {
  const at = findBullet(doc, id);
  const options = alts[id] ?? [];
  const main: MenuEntry[] = [
    { action: "edit", label: "Edit" },
    { action: "replace", label: options.length ? `Replace from library` : "Nothing in your library to swap in", hint: options.length ? String(options.length) : undefined, disabled: !options.length },
  ];
  // The summary and the skills don't move, but they can be taken off.
  if (!at) return [{ entries: main }, { entries: [{ action: "remove", label: "Remove", danger: true, disabled: !doc.singles[id] }] }];
  const last = doc.groups.length - 1;
  const groupLen = doc.groups[at.group].bullets.length;
  main.push(
    { action: "up", label: "Move up", hint: "Alt ↑", disabled: at.group === 0 && at.index === 0 },
    { action: "down", label: "Move down", hint: "Alt ↓", disabled: at.group === last && at.index === groupLen - 1 },
  );
  // Two roles at one employer are told apart by title.
  const shared = (org: string) => doc.groups.filter((g) => g.org === org).length > 1;
  const moveTo = doc.groups.length < 2 ? [] : doc.groups.map((g, i) => ({ action: `to:${i}`, label: g.kind === "role" && shared(g.org) && g.title ? `${g.org}, ${g.title}` : g.org })).filter((_, i) => i !== at.group);
  return [{ entries: main }, ...(moveTo.length ? [{ label: "Move to", entries: moveTo }] : []), { entries: [{ action: "remove", label: "Remove", danger: true }] }];
}
