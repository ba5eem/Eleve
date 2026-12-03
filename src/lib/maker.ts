/**
 * The "Hire me" section on the landing page. Elevé doubles as a portfolio
 * project, so this is the one place the author's public links appear.
 * Links with an empty href are hidden.
 */
export interface MakerLink {
  label: string;
  href: string;
  note: string;
  icon: string;
}

export const MAKER = {
  name: "Baseem",
  role: "Cloud & full-stack engineer · 10 years",
  availability: "100% remote · open to roles worldwide",
  pitch:
    "I designed and built Elevé end to end, from the keyword engine and ATS scoring to the static web app, the iPhone app and its Azure CI/CD. I've spent 10 years shipping with JavaScript/TypeScript, React, Node.js and Postgres, and the cloud side is where I want to go deepest: Azure, containers, Kubernetes, infrastructure and pipelines. I also build fast with AI coding tools like Claude, Codex and Gemini.",
  strengths: ["Azure", "Cloud & DevOps", "Kubernetes", "CI/CD", "Node.js", "React", "Postgres", "Claude · Codex · Gemini"],
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/in/bmissaghi/", note: "Work history", icon: "in" },
    { label: "GitHub", href: "https://github.com/ba5eem", note: "Code & open source", icon: "⌘" },
    { label: "CycleByte", href: "https://cyclebyte.dev", note: "My studio", icon: "◆" },
    { label: "Email", href: "", note: "Get in touch", icon: "@" },
  ] satisfies MakerLink[],
  projects: [
    { label: "Conspectus", href: "https://conspectus.cyclebyte.dev/", note: "Common operating picture for researchers", icon: "🔭" },
    { label: "Portions", href: "https://portions.cyclebyte.dev/", note: "Food portion app", icon: "🥗" },
    { label: "Matchroom", href: "https://matchroom.cyclebyte.dev/", note: "Backgammon app", icon: "🎲" },
  ] satisfies MakerLink[],
};

export const makerLinks = () => MAKER.links.filter((l) => l.href);
export const contactHref = () =>
  MAKER.links.find((l) => l.label === "Email" && l.href)?.href ?? MAKER.links.find((l) => l.label === "LinkedIn")?.href ?? "#";
