import { allAchievements, type CareerLibrary } from "./career.ts";

/**
 * First-run setup, as a checklist rather than a wizard: each step is a fact
 * about the library, done or not, with where to do it. The home screen shows
 * it until everything needed is done or the user hides it.
 */

export type SetupStepId = "experience" | "contact" | "depth" | "letter" | "backup";

export interface SetupStep {
  id: SetupStepId;
  label: string;
  hint: string;
  done: boolean;
  /** Needed for a usable packet; the rest make packets better. */
  required: boolean;
  /** Library section to go to. */
  anchor: string;
}

/** Lines per role that leave room to swap: the generator shows up to five for a recent role. */
export const LINES_FOR_CHOICE = 6;

export function setupSteps(lib: CareerLibrary, lastBackup: number | null): SetupStep[] {
  const lines = allAchievements(lib).length;
  const recent = lib.roles[0];
  const letter = lib.letterParagraphs ?? [];
  return [
    {
      id: "experience",
      label: "Add your experience",
      hint: "Import a resume or add a role. Every line in a packet comes from here.",
      done: lib.roles.length > 0 && lines > 0,
      required: true,
      anchor: "experience",
    },
    {
      id: "contact",
      label: "Check your contact details",
      hint: "Name and email go at the top of every resume and letter.",
      done: !!lib.profile.name.trim() && !!lib.profile.email.trim(),
      required: true,
      anchor: "contact",
    },
    {
      id: "depth",
      label: "Give your latest role more lines than fit",
      hint: `With ${LINES_FOR_CHOICE} or more, each job gets the most relevant ones and you can swap the rest in.`,
      done: !!recent && recent.achievements.filter((a) => a.text.trim()).length >= LINES_FOR_CHOICE,
      required: false,
      anchor: "experience",
    },
    {
      id: "letter",
      label: "Write a letter opening and closing in your voice",
      hint: "Otherwise letters use plain fixed wording around your facts.",
      done: letter.some((p) => p.part === "opening") && letter.some((p) => p.part === "closing"),
      required: false,
      anchor: "letter",
    },
    {
      id: "backup",
      label: "Download a backup",
      hint: "Everything lives only in this browser. A backup file keeps it safe.",
      done: lastBackup != null,
      required: false,
      anchor: "data",
    },
  ];
}

/** True once every step is done. */
export function setupComplete(steps: SetupStep[]): boolean {
  return steps.every((s) => s.done);
}
