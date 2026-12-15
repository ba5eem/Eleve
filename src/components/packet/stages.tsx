/** The five stages of a packet, each with its own tone. */
export type StageId = "posting" | "match" | "resume" | "letter" | "send";

export interface Stage {
  id: StageId;
  n: string;
  label: string;
  /** What the stage gives you, in a few words. */
  promise: string;
  /** Background class for the stage's tile. */
  tone: string;
}

export const STAGES: Stage[] = [
  { id: "posting", n: "01", label: "Posting", promise: "Role, company and what they ask for", tone: "bg-st-posting" },
  { id: "match", n: "02", label: "Match", promise: "Fit score, matched and missing", tone: "bg-st-match" },
  { id: "resume", n: "03", label: "Resume", promise: "Your lines, ranked for this job", tone: "bg-st-resume" },
  { id: "letter", n: "04", label: "Letter", promise: "Built from your paragraphs", tone: "bg-st-letter" },
  { id: "send", n: "05", label: "Send", promise: "Copy, PDF, Word, email or share", tone: "bg-st-send" },
];

export function StageSwatch({ stage, className = "" }: { stage: Stage; className?: string }) {
  return <span aria-hidden className={`swatch ${stage.tone} ${className}`} />;
}
