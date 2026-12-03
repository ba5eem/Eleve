import type { Resume } from "./types.ts";
import { uid } from "./resume.ts";

/**
 * Fictional starter resume shown on first launch so every feature has data
 * to work with. Replace it with your own (everything stays in your browser).
 */
export function sampleResume(): Resume {
  const now = Date.now();
  return {
    id: uid(),
    label: "Master resume",
    createdAt: now,
    updatedAt: now,
    job: { title: "", company: "", url: "", posting: "", ignored: [] },
    basics: {
      name: "Alex Rivera",
      headline: "Senior Full-Stack Engineer",
      email: "alex.rivera@example.com",
      phone: "(555) 010-0199",
      location: "Remote",
      links: ["linkedin.com/in/example", "github.com/example"],
      summary:
        "Full-stack engineer with 8 years of experience building web applications and cloud platforms for startups and mid-size companies. Hands-on with JavaScript, Node.js, React, PostgreSQL and Docker. Comfortable owning features end to end, from design through deployment and on-call.",
    },
    experience: [
      {
        id: uid(),
        company: "Northwind Analytics",
        role: "Senior Software Engineer",
        location: "Remote",
        start: "Mar 2022",
        end: "Present",
        bullets: [
          "Led the rebuild of the customer dashboard in React and Node.js, cutting page load time by 45%.",
          "Designed a PostgreSQL reporting schema that replaced nightly CSV exports for 300+ customers.",
          "Introduced Docker-based CI pipelines, reducing release time from 2 days to 30 minutes.",
          "Mentored 4 junior engineers through code reviews and pairing sessions.",
        ],
      },
      {
        id: uid(),
        company: "Bluefin Labs",
        role: "Software Engineer",
        location: "Austin, TX",
        start: "Jun 2019",
        end: "Feb 2022",
        bullets: [
          "Built REST APIs in Express serving 2M requests per day with 99.9% uptime.",
          "Migrated legacy jQuery pages to React components, shrinking bundle size by 30%.",
          "Automated infrastructure provisioning with Bash and Ansible scripts.",
          "Worked on the billing integration with the payments team.",
        ],
      },
      {
        id: uid(),
        company: "Cobalt Studio",
        role: "Junior Web Developer",
        location: "Austin, TX",
        start: "Jan 2017",
        end: "May 2019",
        bullets: [
          "Shipped 20+ marketing sites and internal tools using JavaScript, HTML and CSS.",
          "Responsible for maintaining the company WordPress and MySQL servers.",
        ],
      },
    ],
    skills: [
      {
        id: uid(),
        name: "Languages & Frameworks",
        items: ["JavaScript", "Node.js", "React", "Express", "HTML", "CSS"],
      },
      {
        id: uid(),
        name: "Data & Infrastructure",
        items: ["PostgreSQL", "MySQL", "Docker", "Ansible", "Linux", "Bash"],
      },
      {
        id: uid(),
        name: "Practices",
        items: ["REST APIs", "Code Review", "Mentoring", "Agile"],
      },
    ],
    education: [
      { id: uid(), school: "State University", degree: "BS, Computer Science", year: "2016" },
    ],
    sections: [
      { id: uid(), title: "Certifications", items: ["AWS Certified Cloud Practitioner (2023)"] },
    ],
  };
}

export const SAMPLE_POSTING = `Senior Full-Stack Engineer (Remote)

We're looking for a Senior Full-Stack Engineer to build and scale our SaaS platform.

Requirements:
- 5+ years of professional experience with JavaScript and TypeScript
- Strong experience with React, Next.js and Node.js
- Experience designing REST and GraphQL APIs
- Solid PostgreSQL and SQL skills
- Experience with AWS or Azure, Docker and Kubernetes
- CI/CD pipelines (GitHub Actions preferred)
- Excellent communication skills and experience mentoring engineers

Nice to have:
- Terraform or other infrastructure as code
- Experience with Redis and observability tools (Grafana, Prometheus)
- Testing with Jest and Playwright`;
