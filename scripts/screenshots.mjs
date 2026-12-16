// Regenerates the web screenshots in docs/screenshots/ used by the README.
// Run `npm run build` first, then `npm run screenshots`. Uses the fictional
// sample profile (Alex Rivera) from src/lib/engine/samples.ts.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { sampleLibrary } from "../src/lib/engine/samples.ts";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const OUT = "docs/screenshots";
const PORT = 4800 + Math.floor(Math.random() * 400);
const BASE = `http://localhost:${PORT}`;

const POSTINGS = [
  {
    status: "interviewing",
    text: `Platform Engineer at Brightwave

Brightwave is hiring a Platform Engineer to help our product teams ship faster.

What you'll do
- Own our deployment pipelines and automate releases across 40 services
- Improve observability and on-call health

What we're looking for
- 4+ years in DevOps, SRE or infrastructure roles
- Hands-on experience with Kubernetes and Terraform
- Experience automating deployments
- Strong Linux and Bash scripting skills

Nice to have
- Experience with Prometheus and Grafana

Benefits
- Learning budget`,
  },
  {
    status: "applied",
    text: `Senior Frontend Engineer at Lumen Health

Requirements
- 5+ years building web applications with React and TypeScript
- Experience with Node.js APIs and PostgreSQL
- Strong eye for accessibility and performance
- Mentoring other engineers

Nice to have
- Experience with Next.js`,
  },
  {
    status: "saved",
    text: `Full-Stack Developer at Copperline

Requirements
- 3+ years with JavaScript, Node.js and React
- Experience with Docker and CI/CD pipelines
- Familiarity with AWS

Nice to have
- GraphQL experience`,
  },
];

const server = spawn(process.execPath, ["scripts/serve-out.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "pipe" });
await new Promise((resolve) => server.stdout.once("data", resolve));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true, reducedMotion: "reduce" });
const page = await context.newPage();
const settle = () => page.waitForTimeout(700);
const shot = async (name) => {
  await settle();
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`${OUT}/${name}.png`);
};

async function generate(text) {
  await page.goto(`${BASE}/app/`);
  await page.getByLabel("Job description").fill(text);
  await page.getByRole("button", { name: "Generate" }).click();
  await page.waitForURL(/\/packet\//);
  await page.getByRole("tab", { name: /Resume/ }).waitFor();
}

try {
  // Public site
  await page.goto(`${BASE}/`);
  await shot("landing");
  await page.goto(`${BASE}/scan/`);
  await shot("scanner");
  await page.goto(`${BASE}/#hire-me`);
  await settle();
  await page.locator("#hire-me").screenshot({ path: `${OUT}/hire-me.png` });

  // Load the sample library from a backup
  await page.goto(`${BASE}/library/`);
  page.once("dialog", (d) => d.accept());
  const backup = JSON.stringify({ app: "eleve", version: 2, library: sampleLibrary(), applications: [] });
  await page.getByLabel("Backup file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(backup) });
  await page.getByText(/Restored your career library/).waitFor();
  await page.getByText(/Restored your career library/).waitFor({ state: "hidden", timeout: 15000 }).catch(() => {});
  await page.goto(`${BASE}/library/`);
  await shot("library");

  // Paste a job, then each stage of the packet
  await page.goto(`${BASE}/app/`);
  await page.getByLabel("Job description").fill(POSTINGS[0].text);
  await shot("home");
  await page.getByRole("button", { name: "Generate" }).click();
  await page.waitForURL(/\/packet\//);
  for (const [tab, name] of [["Posting", "step-posting"], ["Match", "step-match"], ["Resume", "step-resume"], ["Letter", "step-letter"], ["Send", "step-send"]]) {
    await page.getByRole("tab", { name: new RegExp(tab) }).click();
    await page.getByRole("tabpanel").waitFor();
    await shot(name);
  }

  // Save a few applications for the status board
  for (const { text, status } of POSTINGS) {
    await generate(text);
    await page.locator("aside").getByRole("button", { name: "Download PDFs" }).click();
    const offer = page.getByRole("region", { name: "Save this application" });
    await offer.waitFor();
    await offer.getByRole("button", { name: "Save as applied" }).click();
    await page.waitForURL(/\/packet\/\?id=/);
    if (status !== "applied") await page.getByLabel("Application status").selectOption(status);
    await settle();
  }
  await page.goto(`${BASE}/applications/`);
  await shot("applications");
} finally {
  await browser.close();
  server.kill();
}
