/**
 * Known skills and their aliases. A job posting mentioning any alias is
 * credited to the canonical name, and the resume matches if it contains any
 * alias. Add to this list freely; aliases are matched case-insensitively on
 * word boundaries.
 */
export interface SkillDef {
  name: string;
  aliases: string[];
  kind: "tech" | "soft" | "domain";
}

const t = (name: string, ...aliases: string[]): SkillDef => ({ name, aliases: [name.toLowerCase(), ...aliases], kind: "tech" });
const s = (name: string, ...aliases: string[]): SkillDef => ({ name, aliases: [name.toLowerCase(), ...aliases], kind: "soft" });
const d = (name: string, ...aliases: string[]): SkillDef => ({ name, aliases: [name.toLowerCase(), ...aliases], kind: "domain" });

export const SKILLS: SkillDef[] = [
  // Languages
  t("JavaScript", "js", "es6", "ecmascript", "javascript/typescript"),
  t("TypeScript", "ts"),
  t("Python"),
  t("Go", "golang"),
  t("Java"),
  t("Kotlin"),
  t("Swift"),
  t("C#", "c sharp", ".net", "dotnet"),
  t("C++", "cpp"),
  t("Rust"),
  t("Ruby"),
  t("PHP"),
  t("Scala"),
  t("Elixir"),
  t("SQL"),
  t("Bash", "shell scripting", "shell", "bash scripting"),
  t("PowerShell"),
  t("HTML", "html5"),
  t("CSS", "css3", "scss", "sass"),
  // Frontend
  t("React", "react.js", "reactjs"),
  t("Next.js", "nextjs", "next"),
  t("Vue", "vue.js", "vuejs"),
  t("Nuxt", "nuxt.js"),
  t("Angular", "angularjs"),
  t("Svelte", "sveltekit"),
  t("Redux", "redux toolkit"),
  t("Tailwind", "tailwindcss", "tailwind css"),
  t("React Native"),
  t("Electron"),
  t("Webpack"),
  t("Vite"),
  t("Accessibility", "a11y", "wcag"),
  t("PWA", "progressive web app", "progressive web apps"),
  // Backend
  t("Node.js", "node", "nodejs", "node js"),
  t("Express", "express.js", "expressjs"),
  t("NestJS", "nest.js"),
  t("Django"),
  t("FastAPI"),
  t("Flask"),
  t("Spring", "spring boot"),
  t("Rails", "ruby on rails"),
  t("GraphQL", "apollo"),
  t("REST APIs", "rest", "rest api", "restful", "restful apis", "rest apis"),
  t("gRPC"),
  t("WebSockets", "websocket", "socket.io"),
  t("Microservices", "microservice", "microservices architecture"),
  t("Serverless", "aws lambda", "lambda", "azure functions", "cloud functions"),
  t("Prisma"),
  t("ORM", "sequelize", "typeorm", "drizzle"),
  // Data
  t("PostgreSQL", "postgres", "psql"),
  t("MySQL"),
  t("MongoDB", "mongo"),
  t("Redis"),
  t("Elasticsearch", "opensearch"),
  t("DynamoDB"),
  t("Kafka", "apache kafka"),
  t("RabbitMQ"),
  t("Snowflake"),
  t("BigQuery"),
  t("ETL", "data pipelines", "data pipeline"),
  t("Firebase"),
  t("Supabase"),
  // Cloud & DevOps
  t("AWS", "amazon web services", "ec2", "s3"),
  t("Azure", "microsoft azure"),
  t("GCP", "google cloud", "google cloud platform"),
  t("Docker", "containers", "containerization"),
  t("Kubernetes", "k8s", "eks", "aks", "gke"),
  t("Helm"),
  t("Terraform", "infrastructure as code", "iac"),
  t("Ansible"),
  t("CI/CD", "ci", "cd", "continuous integration", "continuous delivery", "continuous deployment", "ci/cd pipelines"),
  t("GitHub Actions"),
  t("GitLab CI", "gitlab"),
  t("Jenkins"),
  t("ArgoCD", "argo cd", "gitops"),
  t("Linux", "unix"),
  t("Nginx"),
  t("Git", "github", "version control"),
  t("Prometheus"),
  t("Grafana"),
  t("Datadog"),
  t("Observability", "monitoring", "logging", "tracing", "opentelemetry"),
  t("SRE", "site reliability", "site reliability engineering"),
  t("DevOps"),
  t("DevSecOps"),
  t("IAM", "identity and access management"),
  t("OAuth", "oauth2", "oidc", "sso", "saml"),
  t("Security", "application security", "appsec", "owasp"),
  // Testing
  t("Testing", "automated testing", "test automation"),
  t("Unit Testing", "unit tests"),
  t("TDD", "test-driven development", "test driven development"),
  t("Jest"),
  t("Vitest"),
  t("Cypress"),
  t("Playwright"),
  // AI
  t("Machine Learning", "ml"),
  t("LLM", "llms", "large language models", "genai", "generative ai"),
  t("AI", "artificial intelligence"),
  t("OpenAI", "openai api"),
  t("RAG", "retrieval augmented generation"),
  // Practices / architecture
  t("System Design", "systems design", "system architecture", "software architecture"),
  t("Distributed Systems"),
  t("Scalability", "scalable", "scale"),
  t("Performance", "performance optimization"),
  t("Reliability", "high availability"),
  t("Incident Management", "incident response", "on-call", "on call"),
  t("Code Review", "code reviews"),
  t("Agile", "scrum", "kanban"),
  t("Automation", "automate", "automated"),
  // Soft skills
  s("Communication", "communication skills", "communicator"),
  s("Leadership", "lead", "leading"),
  s("Mentoring", "mentor", "mentorship", "coaching"),
  s("Collaboration", "cross-functional", "teamwork"),
  s("Stakeholder Management", "stakeholders", "stakeholder"),
  s("Problem Solving", "problem-solving"),
  s("Ownership", "self-starter", "autonomous", "autonomy"),
  s("Documentation", "technical writing", "runbooks"),
  s("Customer Success", "customer-facing", "client-facing"),
  // Domains
  d("SaaS"),
  d("B2B"),
  d("E-commerce", "ecommerce"),
  d("Fintech"),
  d("Payments", "stripe"),
  d("Healthcare", "hipaa"),
  d("Blockchain", "web3", "crypto"),
  d("Startup", "startups", "early-stage"),
  d("Remote", "remote-first", "distributed team"),
];

/** Aliases that are too ambiguous to count on their own in a posting. */
export const AMBIGUOUS_ALIASES = new Set([
  "go", "next", "rest", "ci", "cd", "ts", "lead", "leading", "scale", "scalable", "shell",
  "remote", "spring", "express", "logging", "automate", "automated", "crypto", "stakeholder",
  "stakeholders", "mentor", "coaching", "autonomous", "autonomy", "c sharp",
]);
