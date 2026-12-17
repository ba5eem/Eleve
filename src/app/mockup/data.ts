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

export interface Bullet {
  id: string;
  text: string;
}

export interface Group {
  id: string;
  kind: "role" | "project";
  title: string;
  org: string;
  dates: string;
  location?: string;
  bullets: Bullet[];
}

export interface Alternative {
  id: string;
  text: string;
  /** Where the line lives in the library. */
  source: string;
  /** Which part of the posting it supports. */
  matches: string[];
  /** How the system rates it for this posting. */
  fit: "Strong match" | "Good match" | "Some overlap";
}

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
      { id: "b9", text: "Set up the studio's first automated test and deploy pipeline." },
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
    { id: "a1", text: "Moved 14 services to Docker on AWS ECS with Terraform, saving $210K a year in hosting.", source: "Northwind Logistics, saved wording", matches: ["AWS", "containers"], fit: "Strong match" },
    { id: "a2", text: "Designed the service template every new Northwind service starts from: logging, tracing, health checks and a deploy pipeline.", source: "Northwind Logistics", matches: ["Node.js", "CI/CD"], fit: "Good match" },
    { id: "a3", text: "Ran a Kubernetes proof of concept and wrote the decision record that chose ECS instead.", source: "Northwind Logistics", matches: ["Kubernetes"], fit: "Some overlap" },
  ],
  b2: [
    { id: "a4", text: "Cut the slowest PostgreSQL queries by 85% with partial indexes and rewritten joins, found through pg_stat_statements.", source: "Northwind Logistics, saved wording", matches: ["PostgreSQL"], fit: "Strong match" },
    { id: "a5", text: "Introduced connection pooling with PgBouncer, letting the API scale to 3x traffic on the same database.", source: "Northwind Logistics", matches: ["PostgreSQL", "AWS"], fit: "Good match" },
  ],
  b3: [
    { id: "a6", text: "Cut CI time from 25 minutes to 7 by caching dependencies and running tests in parallel.", source: "Northwind Logistics", matches: ["CI/CD"], fit: "Strong match" },
    { id: "a7", text: "Added canary deploys and automatic rollback, reducing failed releases from 1 in 12 to 1 in 80.", source: "Northwind Logistics", matches: ["CI/CD", "AWS"], fit: "Good match" },
  ],
  b4: [
    { id: "a8", text: "Started and ran the platform guild: monthly talks and an RFC process adopted by 40 engineers.", source: "Northwind Logistics", matches: ["Mentoring", "design reviews"], fit: "Good match" },
    { id: "a9", text: "Interviewed 60+ candidates and rewrote the backend take-home exercise.", source: "Northwind Logistics", matches: ["Mentoring"], fit: "Some overlap" },
  ],
  b5: [
    { id: "a10", text: "Moved event processing from cron jobs to Kafka consumers, cutting data delay from 6 hours to 2 minutes.", source: "Brightpath Learning", matches: ["Node.js", "PostgreSQL"], fit: "Good match" },
  ],
  b6: [
    { id: "a11", text: "Planned and ran the upgrade from PostgreSQL 9.6 to 13 on RDS with 4 minutes of downtime.", source: "Brightpath Learning", matches: ["PostgreSQL", "AWS"], fit: "Strong match" },
  ],
  b7: [
    { id: "a12", text: "Built a React component library used across four internal tools.", source: "Brightpath Learning", matches: ["React"], fit: "Good match" },
  ],
  b8: [
    { id: "a13", text: "Delivered an appointment booking app for a dental group with 9 offices.", source: "Copperline Studio", matches: ["Healthcare"], fit: "Some overlap" },
  ],
  b9: [],
  b10: [
    { id: "a14", text: "Gave a talk on safe PostgreSQL migrations at Austin Node.js, later published on the project blog.", source: "pg-safe-migrate", matches: ["PostgreSQL", "Node.js"], fit: "Good match" },
  ],
  summary: [
    { id: "a15", text: "Platform engineer with 8 years of Node.js, TypeScript and PostgreSQL on AWS. I lead teams through moves to containers and faster delivery, and I like the unglamorous work that keeps systems fast and safe.", source: "Your saved summaries", matches: ["Node.js", "AWS", "containers"], fit: "Strong match" },
    { id: "a16", text: "Software engineer who has spent 8 years making web services faster and easier to ship, most recently leading platform work for a logistics company.", source: "Your saved summaries", matches: ["CI/CD"], fit: "Good match" },
  ],
  skills: [
    { id: "a17", text: "Node.js, TypeScript, PostgreSQL, AWS, Docker, ECS, Terraform, GitHub Actions, React, Kafka", source: "Skills ordered for this posting", matches: ["Required skills first"], fit: "Strong match" },
  ],
};
