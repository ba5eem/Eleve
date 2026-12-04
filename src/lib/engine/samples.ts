import { sampleResume, SAMPLE_POSTING } from "../sample.ts";
import { newProject, type CareerLibrary } from "./career.ts";
import { libraryFromResume } from "./import.ts";

/**
 * Fictional sample data ("Alex Rivera") for demos, screenshots and tests.
 * Never real personal information.
 */
export function sampleLibrary(): CareerLibrary {
  const lib = libraryFromResume(sampleResume(), "sample");
  lib.projects.push(
    newProject(
      { name: "Trailhead", link: "github.com/example/trailhead", description: "Open-source trip planner built with React and Node.js" },
      ["Built a Node.js and PostgreSQL API with automated GitHub Actions deployments to Azure.", "Reached 1,200 monthly users after launch on a community forum."],
      "sample",
    ),
  );
  return lib;
}

export { SAMPLE_POSTING };

export const PLATFORM_POSTING = `Platform Engineer at Brightwave

Brightwave is hiring a Platform Engineer to help our product teams ship faster and more safely.

What you'll do
- Own our deployment pipelines and automate releases across 40 services
- Improve observability and on-call health
- Partner with product engineers to remove friction from their workflow

What we're looking for
- 4+ years in DevOps, SRE or infrastructure roles
- Hands-on experience with Kubernetes and Terraform
- Experience automating deployments
- Strong Linux and Bash scripting skills
- Bachelor's degree in Computer Science or equivalent experience

Nice to have
- AWS Certified Solutions Architect
- Experience with Prometheus and Grafana

Benefits
- Flexible hours
- Learning budget`;

export const LOW_MATCH_POSTING = `Registered Nurse – Intensive Care Unit
Riverside General Hospital

Responsibilities
- Provide direct patient care in a 24-bed ICU
- Administer medications and monitor patient vital signs
- Educate patients and families on care plans

Requirements
- Active RN license in the state
- BLS and ACLS certification
- 2+ years of ICU nursing experience
- Bachelor of Science in Nursing (BSN) preferred
- Excellent communication skills`;
