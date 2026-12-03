export interface Experience {
  id: string;
  company: string;
  role: string;
  location: string;
  start: string;
  end: string;
  bullets: string[];
}

export interface SkillGroup {
  id: string;
  name: string;
  items: string[];
}

export interface Education {
  id: string;
  school: string;
  degree: string;
  year: string;
}

/** Free-form extra section such as Certifications or Projects. */
export interface CustomSection {
  id: string;
  title: string;
  items: string[];
}

export interface TargetJob {
  title: string;
  company: string;
  url: string;
  posting: string;
  /** Keywords the user removed from this posting's keyword list. */
  ignored: string[];
}

export interface Basics {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
  summary: string;
}

export interface Resume {
  id: string;
  /** Version name shown in the dashboard, e.g. "DevOps – Acme". */
  label: string;
  createdAt: number;
  updatedAt: number;
  /** Version this one was duplicated or tailored from. */
  parentId?: string;
  job: TargetJob;
  basics: Basics;
  experience: Experience[];
  skills: SkillGroup[];
  education: Education[];
  sections: CustomSection[];
}

export type SnippetKind = "summary" | "headline" | "bullet" | "skill";

/** A reusable piece of resume content saved in the content library. */
export interface Snippet {
  id: string;
  kind: SnippetKind;
  text: string;
  /** Where it came from or what it's about, e.g. "Northwind – Senior Engineer". */
  context: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  usedCount: number;
}
