# App Store listing

Copy these into App Store Connect for the native app (`ios/`), which ships as a new app under the bundle ID `dev.cyclebyte.eleve`. Apple's guideline 2.3.7 bars pricing terms in the name, subtitle and keywords, so "free" goes in the description and promotional text only. Free is a core feature: keep the price at **Free**, add **no in-app purchases**, and don't add ads or ad SDKs.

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

Paste a job and get a resume and cover letter built only from your own experience, with an ATS scan. Free and private: no ads, no in-app purchases, no data collected.

## Description

Elevé (French for "elevated") turns a job posting into a resume and cover letter for that job, built only from what you've already done.

Paste a job posting. Elevé reads what the role asks for and shows, for each ask, whether your library covers it, partly covers it or doesn't. Then it builds a resume and a cover letter from your own lines, closest matches first. It never invents anything.

FREE IS A CORE FEATURE
• No ads. Ever.
• No in-app purchases, no subscription, no premium tier.
• No account needed.
• Every feature is free.

HOW IT WORKS
• Opportunities: paste a posting to see what you'll do, what they're looking for, and what Elevé found in your library. Every posting you read is saved, with its scores.
• Resume and cover letter: tap a line to edit it, replace it with another wording from your library, move it or remove it. Press and hold to drag. Undo any change.
• ATS scan: a score, notes under the lines that need work, and checks for what applicant tracking systems look for. Re-scan after each change.
• Share: PDF, Word or plain text, through the share sheet.
• Library: your roles, achievements, projects, skills and education, written once and used for every job. Import the resume you already have (PDF or Word) or a library file, and save or restore a backup.
• Seven themes, light and dark. Your resume and cover letter always print on white.
• Optional: Review with Claude. Add your own Claude API key in Settings to get Claude's notes and wordings on the resume and letter.

Scores are transparent estimates, not a prediction of any employer's decision.

PRIVATE BY DESIGN
Your library and opportunities are stored only on your iPhone and are never uploaded. Elevé has no analytics, no trackers and no ads, and we collect nothing. The only network request is Review with Claude, which is off until you add your own API key: it sends the job posting and the document's lines from your phone straight to Anthropic.

Also on the web, free, at eleve.cyclebyte.dev.

## Keywords (100 chars)

resume,cv,ats,job,tailor,career,builder,cover letter,pdf,application,library,scan

## Release notes (What's New), version 2.0.0

A new look, the same as Elevé on the web, with your data just as you left it.

• Opportunities: paste a job to see what it asks for and what your library covers.
• Edit the resume and cover letter right on the page: tap a line to change, replace or move it, or press and hold to drag it.
• ATS scan with notes under the lines that need work.
• Seven themes, light and dark, in Settings (the gear at the top right).
• Import your resume from PDF or Word, and save or restore a backup.
• iPad: the four screens sit in the top bar.
• Optional Review with Claude, using your own API key.

## Screenshots

Version 2.0.0 has new screenshots in [`screenshots/`](screenshots/), in the App Store style: a two-line headline (the second line in the accent colour) and a short line under it, over the app in a frame.

- `iphone-6.9/`: 1320 × 2868 (6.9" display; App Store Connect scales these for smaller iPhones).
- `ipad-13/`: 2048 × 2732 (13" display).

Six of each, in order: Opportunity, Resume (scanned), Cover letter, Library, Opportunities, Themes.

To retake them:

1. The **iOS App Store screenshots** workflow runs the `StoreShots` UI test (`ios/EleveUITests/StoreShots.swift`) on an iPhone 17 Pro Max and an iPad Pro 13-inch simulator with the status bar at 9:41, and uploads the raw screenshots as artifacts (`store-iphone-6.9`, `store-ipad-13`). It runs when the workflow or `StoreShots.swift` changes on a push, or from the Actions tab.
2. `node scripts/store-frames.mjs <artifact folder> iphone-6.9 ios/store/screenshots/iphone-6.9` (and the same with `ipad-13`) adds the headlines and frame. The headlines are in the script.

## Release checklist

1. The version (`MARKETING_VERSION` in the Xcode project) is raised: 2.0.0 for the new design. Build numbers come from the time.
2. The screenshots (above) uploaded to the version in App Store Connect.
3. The description, promotional text, keywords and release notes above are pasted into App Store Connect.
4. The privacy manifest (`ios/Eleve/PrivacyInfo.xcprivacy`) still fits: no tracking, no collected data, and UserDefaults for the app's own settings. Add an entry if the app starts using another of Apple's required-reason APIs.
5. App Privacy: check that "Data Not Collected" still fits (see below), and update it in App Store Connect if not.
6. Run **iOS release (TestFlight)** from the Actions tab, or push a tag `ios-v2.0.0`. It runs the iOS checks first, then signs and uploads.
7. Install the build from TestFlight on an iPhone (and an iPad if you have one) and open each screen with your own data before submitting it for review.

**App Privacy and Review with Claude.** Elevé itself collects nothing. Review with Claude, when the person adds their own API key, sends the job posting and the document's lines to Anthropic under that person's own Anthropic account. Apple counts data as "collected" when it's sent off the device and kept by the developer or its partners; Anthropic isn't Elevé's partner here, and the person sends it with their own key. Whether that still means "Data Not Collected" is the owner's call; the alternative is to declare "Other User Content", not linked to the user and not used for tracking.

For App Review: there's no login to demo. Review with Claude needs the reviewer's own Claude API key, so mention in the review notes that it's optional and off by default.

## URLs

- Marketing URL: https://eleve.cyclebyte.dev/
- Support URL: https://github.com/ba5eem/Eleve/issues
- Privacy policy URL: https://eleve.cyclebyte.dev/privacy/
