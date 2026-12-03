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
  role: "Full-stack & platform engineer",
  pitch:
    "I designed and built Elevé end to end: the keyword engine, ATS scoring, document export, the static web app and the iPhone app. I build with JavaScript/TypeScript, React, Node.js and Postgres, and handle the cloud, CI/CD and DevOps side too. I'm open to remote roles.",
  links: [
    { label: "GitHub", href: "https://github.com/ba5eem", note: "Code & open source", icon: "⌘" },
    { label: "CycleByte", href: "https://cyclebyte.dev", note: "My studio", icon: "◆" },
    { label: "LinkedIn", href: "", note: "Work history", icon: "in" },
    { label: "Portfolio", href: "", note: "More projects", icon: "★" },
    { label: "Email", href: "", note: "Get in touch", icon: "@" },
  ] satisfies MakerLink[],
};

export const makerLinks = () => MAKER.links.filter((l) => l.href);
export const contactHref = () => MAKER.links.find((l) => l.label === "Email" && l.href)?.href ?? makerLinks()[0]?.href ?? "#";
