/**
 * The "Hire me" section on the landing page. Elevé doubles as a portfolio
 * project, so this is the one place the author's public links appear.
 * Links with an empty href are hidden.
 */
export interface MakerLink {
  label: string;
  href: string;
  note: string;
  icon?: string;
  /** Who wrote the code, shown on project cards. */
  credit?: string;
}

export const MAKER = {
  name: "Baseem",
  role: "Software & systems engineer · 9 years",
  availability: "Remote · any level · full-time or contract",
  tagline: ["Curiosity is my constant.", "Technology is my medium."],
  pitch:
    "I'm a software and systems engineer. For nine years I've built software that connects people, data and the physical world: real-time maps and dashboards, IoT and wearable telemetry, drones, augmented reality, cloud platforms and the apps people use every day. I've done it at the University of Hawaiʻi's Applied Research Laboratory, Microsoft and my studio, Cyclebyte. I'm looking for a remote engineering role at any level, full-time or contract.",
  strengths: ["Real-time maps & dashboards", "IoT & wearable telemetry", "Drones", "Augmented reality", "Cloud platforms", "Node.js", "React", "Postgres"],
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/in/bmissaghi/", note: "Work history", icon: "in" },
    { label: "GitHub", href: "https://github.com/ba5eem", note: "Code & open source", icon: "⌘" },
    { label: "CycleByte", href: "https://cyclebyte.dev", note: "My studio", icon: "◆" },
    { label: "Email", href: "", note: "Get in touch", icon: "@" },
  ] satisfies MakerLink[],
  projects: [
    { label: "Spectavi", href: "https://spectavi.cyclebyte.dev/", note: "iPhone AR app that identifies buildings and ships", credit: "Designed & led · AI-coded" },
    { label: "Conspectus", href: "https://conspectus.cyclebyte.dev/", note: "Common operating picture for researchers", credit: "Designed & led · AI-coded" },
    { label: "Portions", href: "https://portions.cyclebyte.dev/", note: "Food portion app", credit: "Designed & coded by me" },
    { label: "Matchroom", href: "https://matchroom.cyclebyte.dev/", note: "Backgammon app", credit: "Designed & led · AI-coded" },
  ] satisfies MakerLink[],
};

export const makerLinks = () => MAKER.links.filter((l) => l.href);
export const contactHref = () =>
  MAKER.links.find((l) => l.label === "Email" && l.href)?.href ?? MAKER.links.find((l) => l.label === "LinkedIn")?.href ?? "#";
