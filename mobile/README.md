# Elevé for iPhone (Expo / React Native)

The native app. It shares the keyword matching, ATS scoring, quick tailor and content-library logic with the web app (`../src/lib`), so scores are identical on both. Data is stored on the device (AsyncStorage), and backups use the same JSON format as the web app, so you can move between them.

**Features:** multiple resume versions, job posting keyword match (tap a missing keyword to add it), quick tailor, content library ranked against the posting, ATS check, preview, and PDF / Word / Markdown export through the iOS share sheet (Mail, Files, AirDrop, LinkedIn…). It also has copy-as-text, an optional read-only share link, and backup/restore through Files.

Free is a core feature: no ads, no in-app purchases, no account. The App Store listing text is in [`store/app-store.md`](store/app-store.md).

## Run it

```bash
cd mobile
npm install
npm start          # scan the QR code with Expo Go, or press i for the iOS simulator (Mac)
npm run typecheck
```

All modules used are included in Expo Go, so you can try it on your phone without a build.

## Ship to the App Store (no Mac needed)

Builds run on Expo's cloud (EAS) macOS machines. The free plan includes a limited number of iOS builds a month.

**One-time setup** (from any computer with Node.js, in `mobile/`):

1. Create a free account at https://expo.dev, then run `npx eas-cli@latest login`.
2. Run `npx eas-cli@latest init`. This adds `extra.eas.projectId` (and `owner`) to `app.json`. Commit that change.
3. Run `npx eas-cli@latest build --platform ios --profile production`. When asked, sign in with your Apple Developer account. EAS creates and stores the distribution certificate and provisioning profile for bundle ID `com.ba5eem.eleve` (change `ios.bundleIdentifier` in `app.json` first if you want a different one).
4. Run `npx eas-cli@latest submit --platform ios --latest`. Let EAS create an App Store Connect API key and the app record. The build then shows up in TestFlight.
5. Create an Expo access token (expo.dev → Account settings → Access tokens) and add it to the GitHub repo as the secret **`EXPO_TOKEN`**.

**After that:** run the **iOS build (EAS)** workflow from the Actions tab, or push a tag like `ios-v1.0.1`. It builds and submits to TestFlight automatically, and build numbers auto-increment. Release from App Store Connect when you're ready.

**For App Review**, you'll need a privacy policy URL. "Data Not Collected" applies, since nothing leaves the device unless the user shares it. You'll also need screenshots, and a demo isn't required (no login).

### Optional: share links

Set the EAS environment variable `EXPO_PUBLIC_WEB_URL` to the web app's URL (e.g. `https://your-domain`) to enable "Share read-only link", which opens the resume in the web app's `/view` page.

## Code layout

| Path | What |
| --- | --- |
| `src/app/` | Screens (Expo Router): resume list, resume editor with tabs, content library |
| `src/components/` | Edit, Match, Library, ATS and Preview tabs, UI kit, menus |
| `src/state/` | Zustand stores persisted to AsyncStorage |
| `src/lib/export.ts` | PDF (expo-print), DOCX, Markdown, share sheet, backups |
| `../src/lib/` | Shared engine, imported as `@shared/*` (see `metro.config.js`) |
