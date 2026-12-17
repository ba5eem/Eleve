# The career library format

Elevé builds every resume and cover letter from your career library: the roles you've held, what you did in them, your summaries, skills and letter paragraphs. You can type it in, or write it once as a JSON file and import it.

This guide describes that file. The [JSON schema](/schema/career-library-1.0.json) describes the same thing for tools: point your editor or validator at it to check a file before you import it.

## How an import works

1. On the Library screen, press **Import**, choose **A career library file (JSON)**, then choose the file.
2. Elevé reads it on your device and shows what it found: how many roles, lines, summaries and skills, and their statuses. Nothing is saved yet.
3. Press **Import**. Into an empty library, the file becomes your library. Into one that already has content, it's merged: new lines are added, lines you already have are skipped, and nothing is overwritten. Undo puts things back.

The file never leaves your device. Files over 5 MB are refused.

## Rules Elevé keeps

- **Only ready content is used.** Every record can carry a `status`. `ready` and `done` (or no status) can go on a resume or letter. `review`, `planned` and anything else are imported and shown, but stay out until you mark them ready.
- **No guessed employers.** An accomplishment goes under a role only when its `employment_id` names that role's `id`. Without one it lands under *No employer yet*, and you choose.
- **One line per accomplishment.** The first wording in `resume_bullets` is the line. The others are kept as other wordings of it, offered when you replace the line, and never shown twice on one resume.
- **Blanks are filled or flagged.** In letter paragraphs, `{{company}}` and `{{role}}` are filled for each job. Any other `{{placeholder}}` is marked *Has blanks to fill*, and flagged by the scan until you fill it.
- **Unknown sections are listed, not lost.** Anything Elevé has no place for is named in the import preview and left out.

## The file

A file is one JSON object. `library_type` and `schema_version` are required; every section is optional.

```json
{
  "library_type": "eleve_career_content_library",
  "schema_version": "1.0.0",
  "profile": {
    "name": "Jordan Example",
    "contact": {
      "email": "jordan@example.com",
      "phone": "+1 555 0100",
      "linkedin": "linkedin.com/in/jordan-example"
    },
    "location": { "city": "Portland", "region": "OR", "country": "USA" }
  },
  "employment_history": [
    {
      "id": "emp-harbor",
      "organization": "Harbor Freight Labs",
      "title": "Senior Software Engineer",
      "location": "Remote",
      "start": "2021-03",
      "end": "",
      "status": "ready"
    }
  ],
  "accomplishments": [
    {
      "id": "acc-latency",
      "employment_id": "emp-harbor",
      "keywords": ["Node.js", "PostgreSQL"],
      "status": "ready",
      "content": {
        "resume_bullets": [
          { "text": "Cut checkout API latency from 900 ms to 120 ms by reworking PostgreSQL queries and indexes." },
          { "text": "Brought p95 checkout latency down 87% with query and index work in PostgreSQL." }
        ],
        "cover_letter": [
          { "text": "At Harbor Freight Labs I took the checkout API from 900 ms to 120 ms, mostly by fixing how we asked PostgreSQL for data." }
        ]
      }
    }
  ],
  "professional_summaries": [
    { "text": "Backend engineer who makes Node.js services fast and dull to operate.", "status": "ready" }
  ],
  "cover_letter_openings": [
    { "text": "{{company}} is hiring a {{role}}, and the work described is the work I like most.", "status": "ready" }
  ],
  "technical_skills": [
    { "name": "Node.js", "years": 8, "status": "ready" },
    { "name": "Kubernetes", "status": "planned" }
  ],
  "education_and_certifications": [
    { "type": "education", "name": "B.S. Computer Science", "organization": "State University", "end": "2016" }
  ]
}
```

## Sections

| Section | What it becomes |
| --- | --- |
| `profile` | Your name, contact details and location, shown at the top of every resume and letter. `contact` values that look like web addresses become links. `positioning` becomes a summary. |
| `employment_history` | Roles. `organization` (or `company`), `title`, `location`, `start` and `end` as `YYYY-MM`, `YYYY` or free text. An empty `end` means Present. `id` is what accomplishments point at. |
| `accomplishments` | Resume lines under the role named by `employment_id`. `content.resume_bullets` holds the wordings; `content.cover_letter` holds letter paragraphs about the same work. `keywords` help match postings. |
| `projects` | Projects with `title` (or `name`), `description`, `links`, and lines in `content.resume_bullets`. |
| `professional_headlines` | Headlines under your name. |
| `professional_summaries`, `career_positioning`, `professional_strengths` | Summaries. |
| `cover_letter_openings`, `cover_letter_closings` | Letter openings and closings. |
| `interview_stories` | `situation`, `task`, `action` and `result`, joined into one letter paragraph and marked for review whatever their `status`: they stay out of generated letters until you reword one and mark it ready. |
| `technical_skills`, `domain_expertise` | Skills. `years`, `proficiency` and `experience_type` are shown with the skill. |
| `education_and_certifications` | Education (`"type": "education"`) and certifications (anything else), with `name`, `organization` and `end` or `year`. |
| `entrepreneurship` | A line under the role with the same company name, or under No employer yet, and a letter paragraph. |
| `ai_assisted_engineering` | A headline, a line and a letter paragraph about how you work with AI tools. |

`created_at`, `language`, `purpose`, `usage_rules` and `statistics` describe the file and are skipped without a note.

## Writing one with an assistant

If you write the file with an AI assistant, give it this guide and the schema, and ask it to:

- use only what you've told it, and mark anything it inferred `"status": "review"`;
- give each accomplishment an `employment_id`, or none if it isn't sure;
- put numbers you've confirmed in the lines, and leave out numbers you haven't.

Then import it and read the preview before you press Import.
