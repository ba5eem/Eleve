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
  /** Who wrote the code, shown on project cards. */
  credit?: string;
}

export const MAKER = {
  name: "Baseem",
  role: "Cloud & full-stack engineer · 10 years",
  availability: "100% remote · open to roles worldwide",
  pitch:
    "I designed Elevé and managed its build end to end as an AI-driven project: I set the product vision, features, design and priorities, directed and reviewed the work, and set up its Azure hosting. Claude wrote the code. Before that I spent 10 years building software with JavaScript/TypeScript, React, Node.js and Postgres. The cloud is where I want to go deepest: Azure, containers, Kubernetes, infrastructure and pipelines. I'm fluent at shipping with AI coding tools like Claude, Codex and Gemini.",
  strengths: ["Azure", "Cloud & DevOps", "Kubernetes", "CI/CD", "Node.js", "React", "Postgres", "Claude · Codex · Gemini"],
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/in/bmissaghi/", note: "Work history", icon: "in" },
    { label: "GitHub", href: "https://github.com/ba5eem", note: "Code & open source", icon: "⌘" },
    { label: "CycleByte", href: "https://cyclebyte.dev", note: "My studio", icon: "◆" },
    { label: "Email", href: "", note: "Get in touch", icon: "@" },
  ] satisfies MakerLink[],
  projects: [
    { label: "Spectavi", href: "https://spectavi.cyclebyte.dev/", note: "iPhone AR app that identifies buildings and ships", icon: "📡", credit: "Designed & led · AI-coded" },
    { label: "Conspectus", href: "https://conspectus.cyclebyte.dev/", note: "Common operating picture for researchers", icon: "🔭", credit: "Designed & led · AI-coded" },
    { label: "Portions", href: "https://portions.cyclebyte.dev/", note: "Food portion app", icon: "🥗", credit: "Designed & coded by me" },
    { label: "Matchroom", href: "https://matchroom.cyclebyte.dev/", note: "Backgammon app", icon: "🎲", credit: "Designed & led · AI-coded" },
  ] satisfies MakerLink[],
};

export const makerLinks = () => MAKER.links.filter((l) => l.href);
export const contactHref = () =>
  MAKER.links.find((l) => l.label === "Email" && l.href)?.href ?? MAKER.links.find((l) => l.label === "LinkedIn")?.href ?? "#";
