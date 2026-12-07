# App Store listing

Copy these into App Store Connect for the native app (`ios/`), which ships under the same bundle ID as the earlier Expo app, `com.ba5eem.eleve`. Apple's guideline 2.3.7 bars pricing terms in the name, subtitle and keywords, so "free" goes in the description and promotional text only. Free is a core feature: keep the price at **Free**, add **no in-app purchases**, and don't add ads or ad SDKs.

| Field | Value |
| --- | --- |
| Name | Elevé |
| Subtitle (30 chars) | Fit your resume to the job |
| Price | Free (tier 0) |
| In-app purchases | None |
| Category | Business (secondary: Productivity) |
| Age rating | 4+ |
| App Privacy | Data Not Collected |

## Promotional text (170 chars)

Paste a job, see the experience you already have that fits, and build a tailored resume step by step. Free and private: no ads, no in-app purchases, no data collected.

## Description

Elevé (French for "elevated") guides you from a job posting to a tailored resume.

Paste a job description. Elevé shows what the role asks for, finds the roles, achievements and projects from your history that support each requirement, and asks about the gaps one question at a time. It never adds anything you didn't write. Then refine each section and export a clean PDF or Word file.

Your career history is saved once in a reusable library, so every application starts further ahead.

FREE IS A CORE FEATURE
• No ads. Ever.
• No in-app purchases, no subscription, no premium tier.
• No account or sign-up.
• Every feature is free.

HOW IT WORKS
• The job: title, company, skills, requirements, years and education, ready to correct if needed.
• Your matches: evidence from your own experience for each requirement, with the reason shown.
• Your story: short questions about gaps. Pick an example, write a new one, or skip.
• Refine: summary, experience, skills, projects and education, one section at a time.
• Review: alignment from start to finish, supported requirements, remaining gaps, format checks, and PDF, Word or text export.
• Career library: import the resume you already have (PDF, Word or pasted text), read on your iPhone.
• Applications: track each one as Draft, Ready, Applied, Interviewing, Offer or Closed.

Scores are transparent estimates that explain every change. They are not a prediction of any employer's decision.

PRIVATE BY DESIGN: NO DATA COLLECTED
Your career library and applications are stored only on your iPhone and are never uploaded. Elevé has no account, no analytics, no trackers and no ads, and makes no network requests of its own. We collect nothing.

Also on the web, free, at eleve.cyclebyte.dev.

## Keywords (100 chars)

resume,cv,ats,job,tailor,career,builder,match,pdf,application,interview,library

## What's new in 1.1 (release notes)

Elevé is rebuilt as a native iPhone app: smaller, faster and closer to the web app's step-by-step flow. Import your resume from a PDF or Word file, use larger text sizes, dark mode and VoiceOver throughout, and on iPad. Your career library and applications come across automatically. Want a clean slate? Start fresh from the career library erases everything after asking.

## Screenshots

In [`screenshots/`](screenshots/), from the simulator with the fictional sample profile, in light mode at the default text size:

- `iphone-6.9/`: 1320 × 2868 (6.9" display; App Store Connect scales these for smaller iPhones). Home, Job, Matches, Story, Refine, Review.
- `ipad-13/`: 2048 × 2732 (13" display). Home, Matches, Refine, Review.

To retake them, launch with the Debug flags in `EleveApp.swift` (`-resetData -demo -demoSample -demoStep matches`, and `-demoPrefill` for Home) and override the status bar with `xcrun simctl status_bar <device> override --time 9:41`.

## URLs

- Marketing URL: https://eleve.cyclebyte.dev/
- Support URL: https://github.com/ba5eem/Eleve/issues
- Privacy policy URL: https://eleve.cyclebyte.dev/privacy/
