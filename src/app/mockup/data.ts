/**
 * Simulated data for the Milestone 1 mockup. A fictional person and a
 * fictional posting; nothing here comes from the engine yet.
 */

export type Coverage = "covered" | "partly" | "gap";

export interface Requirement {
  text: string;
  coverage: Coverage;
}

export const OPPORTUNITY = {
  title: "Senior Software Engineer, Platform",
  company: "Lumen Health",
  location: "Remote, United States",
  pay: "$165,000 to $195,000",
  type: "Full time",
  posted: "Posted 3 days ago",
  about:
    "Lumen Health builds scheduling and records software used by 400 community clinics. The platform team owns the services every clinic depends on: appointments, billing and the data pipeline behind them. You'll join a team of six and take the lead on making those services faster, cheaper to run and easier to change.",
  doing: [
    "Design and build Node.js services that handle millions of appointment events a month.",
    "Own PostgreSQL performance: schema design, query tuning and safe migrations.",
    "Move the remaining services from EC2 to containers on AWS.",
    "Improve CI/CD so every engineer can ship to production safely, several times a day.",
    "Mentor engineers and lead design reviews.",
  ],
  required: [
    { text: "6+ years building production web services", coverage: "covered" },
    { text: "Deep experience with Node.js and TypeScript", coverage: "covered" },
    { text: "PostgreSQL at scale: indexing, query plans, migrations", coverage: "covered" },
    { text: "Running services on AWS", coverage: "covered" },
    { text: "Building and maintaining CI/CD pipelines", coverage: "covered" },
    { text: "Experience mentoring other engineers", coverage: "covered" },
  ] as Requirement[],
  preferred: [
    { text: "Kubernetes or ECS in production", coverage: "partly" },
    { text: "React for internal tools", coverage: "covered" },
    { text: "Healthcare or other regulated data (HIPAA)", coverage: "gap" },
  ] as Requirement[],
  /** Words the system picked out of the posting, highlighted in the text. */
  keyTerms: ["Node.js", "PostgreSQL", "TypeScript", "AWS", "CI/CD", "containers", "React", "Kubernetes", "HIPAA", "mentor", "Mentor"],
};

export type { Alternative, Bullet, Group } from "@/ui/doc";
import type { Alternative, Bullet, Group } from "@/ui/doc";

export const PERSON = {
  name: "Alex Rivera",
  headline: "Senior Software Engineer",
  contact: ["Austin, TX", "alex.rivera@example.com", "(512) 555-0142", "linkedin.com/in/alexrivera-example"],
};

export const SUMMARY: Bullet = {
  id: "summary",
  text: "Backend-leaning engineer with 8 years building Node.js and TypeScript services on AWS. I make PostgreSQL fast, pipelines boring and teams faster, and I've led platform work at two companies through growth from thousands to millions of users.",
};

export const SKILLS: Bullet = {
  id: "skills",
  text: "Node.js, TypeScript, PostgreSQL, AWS (ECS, Lambda, RDS), Docker, GitHub Actions, Terraform, React, Redis, Kafka",
};

export const GROUPS: Group[] = [
  {
    id: "northwind",
    kind: "role",
    title: "Senior Software Engineer",
    org: "Northwind Logistics",
    dates: "2021 to present",
    location: "Austin, TX",
    bullets: [
      { id: "b1", text: "Led the move of 14 Node.js services from EC2 to containers on AWS ECS, cutting hosting cost 38% and deploy time from 40 minutes to 6." },
      { id: "b2", text: "Tuned PostgreSQL schemas and queries for the shipment tracking API, bringing p95 latency from 900 ms to 120 ms at 3M requests a day." },
      { id: "b3", text: "Rebuilt CI/CD on GitHub Actions with preview environments, taking the team from weekly releases to 20 deploys a day." },
      { id: "b4", text: "Mentored four engineers and ran the weekly design review for the platform group." },
    ],
  },
  {
    id: "brightpath",
    kind: "role",
    title: "Software Engineer",
    org: "Brightpath Learning",
    dates: "2018 to 2021",
    location: "Remote",
    bullets: [
      { id: "b5", text: "Built the TypeScript event pipeline that processed 2M student activity events a day into PostgreSQL and Redshift." },
      { id: "b6", text: "Wrote zero-downtime migration tooling used for 60+ schema changes on a 2 TB PostgreSQL database." },
      { id: "b7", text: "Shipped a React admin console that replaced three spreadsheets and saved support 10 hours a week." },
    ],
  },
  {
    id: "copperline",
    kind: "role",
    title: "Full-Stack Developer",
    org: "Copperline Studio",
    dates: "2016 to 2018",
    location: "Austin, TX",
    bullets: [
      { id: "b8", text: "Built Node.js and React web apps for 12 clients, from first sketch to launch." },
      { id: "b9", text: "Helped set up the studio's first automated test and deploy pipeline." },
    ],
  },
  {
    id: "project",
    kind: "project",
    title: "Open-source maintainer",
    org: "pg-safe-migrate",
    dates: "2020 to present",
    bullets: [{ id: "b10", text: "Maintain a PostgreSQL migration linter that flags locking changes before they reach production; 1,900 GitHub stars." }],
  },
];

export const EDUCATION = { degree: "B.S. Computer Science", school: "Texas State University", year: "2016" };

/** Library lines the system ranked as alternatives, per bullet (fictional). */
export const ALTERNATIVES: Record<string, Alternative[]> = {
  b1: [
    {
      id: "a1",
      text: "Moved 14 services to Docker on AWS ECS with Terraform, saving $210K a year in hosting.",
      source: "Northwind Logistics, saved wording",
      matches: ["AWS", "containers"],
      fit: "Strong match",
    },
    {
      id: "a2",
      text: "Designed the service template every new Northwind service starts from: logging, tracing, health checks and a deploy pipeline.",
      source: "Northwind Logistics",
      matches: ["Node.js", "CI/CD"],
      fit: "Good match",
    },
    { id: "a3", text: "Ran a Kubernetes proof of concept and wrote the decision record that chose ECS instead.", source: "Northwind Logistics", matches: ["Kubernetes"], fit: "Some overlap" },
  ],
  b2: [
    {
      id: "a4",
      text: "Cut the slowest PostgreSQL queries by 85% with partial indexes and rewritten joins, found through pg_stat_statements.",
      source: "Northwind Logistics, saved wording",
      matches: ["PostgreSQL"],
      fit: "Strong match",
    },
    {
      id: "a5",
      text: "Introduced connection pooling with PgBouncer, letting the API scale to 3x traffic on the same database.",
      source: "Northwind Logistics",
      matches: ["PostgreSQL", "AWS"],
      fit: "Good match",
    },
  ],
  b3: [
    { id: "a6", text: "Cut CI time from 25 minutes to 7 by caching dependencies and running tests in parallel.", source: "Northwind Logistics", matches: ["CI/CD"], fit: "Strong match" },
    { id: "a7", text: "Added canary deploys and automatic rollback, reducing failed releases from 1 in 12 to 1 in 80.", source: "Northwind Logistics", matches: ["CI/CD", "AWS"], fit: "Good match" },
  ],
  b4: [
    {
      id: "a8",
      text: "Started and ran the platform guild: monthly talks and an RFC process adopted by 40 engineers.",
      source: "Northwind Logistics",
      matches: ["Mentoring", "design reviews"],
      fit: "Good match",
    },
    { id: "a9", text: "Interviewed 60+ candidates and rewrote the backend take-home exercise.", source: "Northwind Logistics", matches: ["Mentoring"], fit: "Some overlap" },
  ],
  b5: [
    {
      id: "a10",
      text: "Moved event processing from cron jobs to Kafka consumers, cutting data delay from 6 hours to 2 minutes.",
      source: "Brightpath Learning",
      matches: ["Node.js", "PostgreSQL"],
      fit: "Good match",
    },
  ],
  b6: [
    { id: "a11", text: "Planned and ran the upgrade from PostgreSQL 9.6 to 13 on RDS with 4 minutes of downtime.", source: "Brightpath Learning", matches: ["PostgreSQL", "AWS"], fit: "Strong match" },
  ],
  b7: [{ id: "a12", text: "Built a React component library used across four internal tools.", source: "Brightpath Learning", matches: ["React"], fit: "Good match" }],
  b8: [{ id: "a13", text: "Delivered an appointment booking app for a dental group with 9 offices.", source: "Copperline Studio", matches: ["Healthcare"], fit: "Some overlap" }],
  b9: [
    { id: "a18", text: "Set up the studio's first CI pipeline, cutting release prep from a day to 20 minutes.", source: "Copperline Studio, saved wording", matches: ["CI/CD"], fit: "Strong match" },
  ],
  b10: [
    {
      id: "a14",
      text: "Gave a talk on safe PostgreSQL migrations at Austin Node.js, later published on the project blog.",
      source: "pg-safe-migrate",
      matches: ["PostgreSQL", "Node.js"],
      fit: "Good match",
    },
  ],
  summary: [
    {
      id: "a15",
      text: "Platform engineer with 8 years of Node.js, TypeScript and PostgreSQL on AWS. I lead teams through moves to containers and faster delivery, and I like the unglamorous work that keeps systems fast and safe.",
      source: "Your saved summaries",
      matches: ["Node.js", "AWS", "containers"],
      fit: "Strong match",
    },
    {
      id: "a16",
      text: "Software engineer who has spent 8 years making web services faster and easier to ship, most recently leading platform work for a logistics company.",
      source: "Your saved summaries",
      matches: ["CI/CD"],
      fit: "Good match",
    },
  ],
  skills: [
    {
      id: "a17",
      text: "Node.js, TypeScript, PostgreSQL, AWS, Docker, ECS, Terraform, GitHub Actions, React, Kafka",
      source: "Skills ordered for this posting",
      matches: ["Required skills first"],
      fit: "Strong match",
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Cover letter                                                        */
/* ------------------------------------------------------------------ */

export const LETTER = {
  greeting: "Dear Lumen Health platform team,",
  signoff: "Best regards,",
  paragraphs: [
    { id: "p1", text: "I am writing to apply for the Senior Software Engineer, Platform role. I have spent eight years building backend services and I think I would be a good fit for your team." },
    {
      id: "p2",
      text: "At Northwind Logistics I led the move of 14 Node.js services from EC2 to containers on AWS ECS, which cut hosting cost 38% and deploy time from 40 minutes to 6. I also brought the shipment tracking API from 900 ms to 120 ms at p95 by reworking its PostgreSQL schema and queries.",
    },
    {
      id: "p3",
      text: "Your clinics depend on appointments and billing being fast and correct every day. That is the kind of work I like most: making the services underneath a product quieter, cheaper and safer to change.",
    },
    { id: "p4", text: "I would welcome the chance to talk about how I could help the platform team. Thank you for your time." },
  ] as Bullet[],
};

export const LETTER_ALTERNATIVES: Record<string, Alternative[]> = {
  p1: [
    {
      id: "l1",
      text: "Lumen Health's platform team is moving services to containers and speeding up delivery, which is exactly the work I've led for the last three years at Northwind Logistics.",
      source: "Opening, written for this posting",
      matches: ["containers", "CI/CD"],
      fit: "Strong match",
    },
    {
      id: "l2",
      text: "I'm a backend engineer with eight years of Node.js, TypeScript and PostgreSQL on AWS, and I'd like to bring that to the platform team at Lumen Health.",
      source: "Your saved openings",
      matches: ["Node.js", "PostgreSQL", "AWS"],
      fit: "Good match",
    },
  ],
  p2: [
    {
      id: "l3",
      text: "At Brightpath Learning I built the TypeScript pipeline that processed 2M events a day and wrote the migration tooling behind 60+ zero-downtime PostgreSQL changes.",
      source: "From your Brightpath Learning lines",
      matches: ["TypeScript", "PostgreSQL"],
      fit: "Good match",
    },
  ],
  p3: [
    {
      id: "l4",
      text: "Healthcare software has to be dependable before it is clever. I'd bring the same care I gave Northwind's tracking API, where a slow page meant a missed delivery, to the services your clinics rely on.",
      source: "Why this company, written for this posting",
      matches: ["Lumen Health"],
      fit: "Strong match",
    },
  ],
  p4: [
    {
      id: "l5",
      text: "I'd be glad to walk through the ECS migration or the PostgreSQL work in more detail. Thank you for considering me.",
      source: "Your saved closings",
      matches: ["AWS", "PostgreSQL"],
      fit: "Good match",
    },
  ],
};

/** The posting's terms an ATS would look for, for the simulated scan. */
export const SCAN_TERMS = {
  required: ["Node.js", "TypeScript", "PostgreSQL", "AWS", "CI/CD"],
  preferred: ["Kubernetes", "React"],
};

/* ------------------------------------------------------------------ */
/* Saved opportunities and the library screen (fictional)              */
/* ------------------------------------------------------------------ */

export interface SavedOpportunity {
  id: string;
  title: string;
  company: string;
  added: string;
  source: "Pasted" | "From Borderless";
  resumeScore: number | null;
  letterScore: number | null;
}

export const SAVED: SavedOpportunity[] = [
  { id: "lumen", title: OPPORTUNITY.title, company: OPPORTUNITY.company, added: "Today", source: "From Borderless", resumeScore: null, letterScore: null },
  { id: "kestrel", title: "Staff Engineer, Data Platform", company: "Kestrel Analytics", added: "Dec 12", source: "Pasted", resumeScore: 88, letterScore: 91 },
  { id: "tidewater", title: "Backend Engineer", company: "Tidewater Systems", added: "Dec 9", source: "From Borderless", resumeScore: 76, letterScore: null },
  { id: "northbeam", title: "Senior Node.js Engineer", company: "Northbeam Labs", added: "Dec 3", source: "Pasted", resumeScore: 93, letterScore: 85 },
];

/** The statuses the career content library format uses. Only "ready" goes into a resume or letter. */
export type Status = "ready" | "review" | "planned";

export interface LibLine {
  id: string;
  text: string;
  status: Status;
  /** How many wordings the library has for this line, the one shown included. */
  wordings: number;
}

export interface LibGroup {
  id: string;
  title: string;
  org: string;
  dates: string;
  lines: LibLine[];
}

const lineFrom = (b: Bullet, status: Status = "ready"): LibLine => ({ id: b.id, text: b.text, status, wordings: 1 + (ALTERNATIVES[b.id]?.length ?? 0) });

export interface Library {
  roles: LibGroup[];
  projects: LibGroup[];
  unassigned: LibLine[];
  summaries: LibLine[];
  letter: LibLine[];
  skills: { name: string; status: Status }[];
}

export const LIBRARY: Library = {
  roles: GROUPS.filter((g) => g.kind === "role").map(
    (g): LibGroup => ({
      id: g.id,
      title: g.title,
      org: g.org,
      dates: g.dates,
      lines: [
        ...g.bullets.map((b) => lineFrom(b)),
        ...(g.id === "brightpath" ? [{ id: "r1", text: "Led the on-call rotation for the data team and cut weekend pages by half.", status: "review" as Status, wordings: 1 }] : []),
      ],
    }),
  ),
  projects: [
    ...GROUPS.filter((g) => g.kind === "project").map((g): LibGroup => ({ id: g.id, title: g.title, org: g.org, dates: g.dates, lines: g.bullets.map((b) => lineFrom(b)) })),
    {
      id: "queue",
      title: "Side project",
      org: "tiny-queue",
      dates: "Planned",
      lines: [{ id: "q1", text: "A Postgres-backed job queue for small Node.js apps.", status: "planned" as Status, wordings: 1 }],
    },
  ],
  /** Accomplishments with no employer in the file: never attached to a role automatically. */
  unassigned: [
    { id: "u1", text: "Ran a home-lab Kubernetes cluster to practise rolling deploys and autoscaling.", status: "review" as Status, wordings: 1 },
    { id: "u2", text: "Wrote the team guide to PostgreSQL indexing, used in onboarding for 30+ engineers.", status: "ready" as Status, wordings: 2 },
  ],
  summaries: [SUMMARY, ...(ALTERNATIVES.summary ?? [])].map((s, i): LibLine => ({ id: `s${i}`, text: s.text, status: "ready", wordings: 1 })),
  letter: [
    ...LETTER.paragraphs.map((p): LibLine => ({ id: `lp-${p.id}`, text: p.text, status: "ready", wordings: 1 + (LETTER_ALTERNATIVES[p.id]?.length ?? 0) })),
    { id: "lp-x", text: "I'd love to bring that experience to {company}'s {team} team.", status: "review", wordings: 1 },
  ],
  skills: [
    ...SKILLS.text.split(/,\s*(?![^(]*\))/).map((name) => ({ name, status: "ready" as Status })),
    { name: "Go", status: "review" as Status },
    { name: "Kubernetes", status: "planned" as Status },
  ],
};
