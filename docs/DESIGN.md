# Elevé design system

The approved design for the new interface (Milestones 1 and 2). The code lives in `src/ui/`. The clickable mockup it was approved from has been removed; the app at `/app/` is now the reference. Anything new should be built from these pieces and tokens, not beside them.

## Principles

- **The documents are the interface.** The resume and cover letter are white paper you change in place. No form builder, no permanent toolbar.
- **One flow for every document:** click a line (press and hold on a phone) for its options: edit, replace from the library, move, remove. Drag to reorder. Undo anything.
- **The scan is the finish line.** Run ATS scan, fix the marked lines with the same flow, then Re-scan or Download PDF.
- **Nothing is invented.** Replacements come from the user's library, and each says where it came from.
- **Private by default.** No third-party fonts, scripts or calls.

## Files

| File | What it is |
| --- | --- |
| `src/ui/tokens.css` | Shared scale (space, type, radii, motion, z-index), the seven themes, and the document tokens. |
| `src/ui/components.css` | Every component's styles, scoped under `.ev`. Colours only through tokens. |
| `src/ui/doc.ts` | The document model: `Doc` (fixed lines plus groups of movable lines), `Group`, `Bullet`, `Alternative`, and pure operations (`textOf`, `setText`, `moveBullet`, `removeBullet`). |
| `src/ui/DocEditor.tsx` | The editable document: gestures, menu, inline edit, replace with preview, drag and keyboard moves, undo, toast, and the scan card. Generic over resume and letter; the page supplies the body layout and the scan function. |
| `src/ui/menus.tsx` | A line's options: popover on wide screens, bottom sheet on phones, with arrow-key navigation. |
| `src/ui/EditLine.tsx` | Inline editing in an auto-sized text area. Enter saves, Escape cancels. |
| `src/ui/ReplacePanel.tsx` | Library alternatives, closest first; the pick previews in the document until confirmed. Side panel on wide screens, sheet under 60rem. |
| `src/ui/ScanCard.tsx`, `src/ui/scan.ts` | The scan's states (ready, scanning, result, changed since the scan) and its result type. |
| `src/ui/ImportPanel.tsx` | Import a library from JSON: choose or drop a file, preview counts by section and status with notes, then Import. Nothing is saved before Import. 5 MB limit. |
| `src/ui/TabBar.tsx` | The phone tab bar and the shared tab icons. |
| `src/ui/ThemePicker.tsx`, `src/ui/themes.ts` | Theme cards drawn in their own theme, and `useTheme`, which keeps the choice in the browser. |

## Tokens

**Space** (4px scale): `--space-3xs` 2, `2xs` 4, `xs` 8, `sm` 12, `md` 16, `lg` 24, `xl` 40, `2xl` 64, `3xl` 96. The documents' inner spacing follows print metrics and is the one exception.

**Type:** Instrument Sans Variable (self-hosted) everywhere; Terminal uses the system monospace. Sizes `--text-xs` 0.75rem up to `--text-3xl` 2.05rem. Headings weight 680, tracking −0.025em. Numbers use tabular figures (`.num`).

**Shape:** cards 12px, controls 10px, lines 6px, pills; 1px hairlines.

**Motion:** `--ease-out` (0.16, 1, 0.3, 1); `--dur-micro` 120ms for hover and press, `--dur-short` 220ms for menus, sheets, panels and screen changes, `--dur-scan` 1400ms for the scan. Moves animate with FLIP. Everything collapses to near zero under `prefers-reduced-motion`. No `transition: all`.

**Colour roles** (each theme sets all of them):

| Token | Role |
| --- | --- |
| `--color-paper`, `-2`, `-3` | Page, raised surface, pressed or selected surface |
| `--color-ink`, `-2`, `--color-muted` | Text, secondary text, labels and meta |
| `--color-rule`, `-2` | Hairlines |
| `--color-accent`, `--color-accent-ink` | The one accent, and text on it |
| `--color-accent-soft`, `-soft-ink` | Selected, "in your library", the open tab |
| `--color-good`, `--color-warn`, `--color-warn-soft` | Scan results: pass, worth a look, fix |
| `--color-focus` | Focus ring |
| `--sw-1` to `--sw-9` | The theme's swatch strip |

**Documents:** `--doc-*` tokens keep the resume and letter white in every theme. Inside `.doc` the colour roles are remapped to them, so components work unchanged on paper. Flagged lines use `--doc-warn`, `--doc-warn-soft` and `--doc-warn-line`.

## Themes

Night Shift (default), Departures, Blueprint, Island Dusk, Terminal, Paper (light), Glacier (light). Set with `data-theme` on the root. Each passes WCAG AA contrast (checked with axe on every screen).

To add a theme: a `[data-theme="id"]` block in `tokens.css` setting every colour role and the nine swatches, plus an entry in `themes.ts`.

## Components

- **Button** `.btn`, with `--primary` (one per area), `--quiet`, `--lg`, `--block`. 40px tall, 48px for `--lg`; labels don't wrap.
- **Tag** `.tag`, with `--in` (accent), `--out` (outline), `--good`, `--warn`, `--bad`. Always words, never colour alone.
- **Top bar** `.bar` with `.steps` tabs and the Theme link. Phones hide them in favour of the tab bar.
- **Tab bar** `.tabs`: floating, 62px, radius 28, five tabs (Jobs, Resume, Letter, Library, Theme). Icons only; the open tab gets a soft accent blob and its name. Shown under 48rem.
- **Document** `.doc` with `.item` lines. States: hover, selected, pressing, lifted, ghost (while dragging), preview, flash (after a change), flagged with a note, and "changed since the scan".
- **Menu** `.menu` (popover) and `.sheet` (phones), with `.scrim`.
- **Replace panel** `.replace` with `.alt` radio cards.
- **Scan card** `.scan`: ready, scanning (progress bar), result (score, grade, the lines to look at, all checks), and the actions Re-scan and Download PDF.
- **Theme card** `.swatch-card`, in a radio group.
- **Opportunities** `.jobs`: a paste box (`.paste`) and the saved list (`.job` cards with source, date and scan scores). An opened opportunity has a back link (`.back`).
- **Library** `.lib`: filter chips (`.chip`, a radio group) for All, Ready, Needs review and Planned. There are sections (`.lib-section`) for experience, no employer yet, projects, summaries, letter paragraphs and skills. Each line is a `.lib-line` with a status tag, the number of wordings, and "Has blanks to fill" when it has placeholders. Clicking or tapping a line opens the same menu as the documents, with Edit, Mark as, Move to (or Choose a role) and Remove, and every change can be undone.
- **Dialog** `.dialog`: centred on wide screens, a sheet on phones. It's used for Import.
- **Toast** `.toast` with Undo, and a polite live region for screen readers.

## Interaction rules

- **Mouse:** click for options; press and move more than 5px to drag. Right-click opens options too.
- **Touch:** a swipe scrolls; hold for 420ms to lift a line (light vibration). Then release for options, or move to drag. The page doesn't scroll while a line is lifted, and dragging near an edge scrolls.
- **Keyboard:** Tab to a line, Enter for options, arrow keys in menus, Alt+↑/↓ to move, Escape to close, Ctrl or Cmd+Z to undo.
- **Every change** shows a toast with Undo and is announced to screen readers.
- **Replace** never changes anything until "Use this"; "Keep current" leaves the line as it was.
- **The scan is a snapshot.** A changed line says so until the next scan, and Re-scan becomes the main action.
- **Screens keep their state** when you switch tabs.

## Responsive

Checked at 320, 375, 414, 768, 1024, 1280 and 1440px wide, with no sideways scrolling.

- Under 60rem: the replace panel becomes a sheet, and the opportunity screen goes to one column.
- Under 48rem: the tab bar replaces the top tabs.
- Under 40rem: menus become sheets, the scan card stacks with its actions first, and the document runs nearly edge to edge.
