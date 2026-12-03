/** Custom drag-and-drop payload types used across the editor. */
export const KEYWORD_MIME = "application/x-rt-keyword";
export const SKILL_MIME = "application/x-rt-skill";

export interface SkillDragPayload {
  groupId: string;
  index: number;
}

/**
 * Start dragging a keyword. text/plain is set too, so dropping it onto any
 * text field inserts the word at the drop position natively.
 */
export function startKeywordDrag(e: React.DragEvent, term: string) {
  e.dataTransfer.setData(KEYWORD_MIME, term);
  e.dataTransfer.setData("text/plain", term);
  e.dataTransfer.effectAllowed = "copy";
}

export function hasType(e: React.DragEvent, mime: string) {
  return Array.from(e.dataTransfer.types).includes(mime);
}
