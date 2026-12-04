# Elevé for iPhone (Expo / React Native)

The native app. It runs the same engine and flow transitions as the web app (`../src/lib/engine`), so parsing, matching and scores are identical on both. Data is stored on the device (AsyncStorage). Backups use the same v2 JSON format as the web app (`{ library, applications }`), and older backups are migrated on restore.

**The flow:** paste a job description, check what Elevé understood, review evidence-backed matches, answer questions about gaps (pick an example, write one, or skip), refine each section, then share a PDF, Word or Markdown file through the iOS share sheet. Also: a career library, application history with statuses, resume import by pasting text, copy as plain text, and backup and restore through Files.

There are no ads, purchases or accounts. The App Store listing text is in [`store/app-store.md`](store/app-store.md).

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
| `src/app/` | Screens (Expo Router): home, `apply/[id]` (the five steps), library, applications, import |
| `src/components/Steps.tsx` | The five step screens |
| `src/components/` | UI kit and menus |
| `src/state/stores.ts` | Shared store factory (`../src/lib/state`) bound to AsyncStorage |
| `src/lib/export.ts` | PDF (expo-print), DOCX, Markdown, share sheet, backups |
| `../src/lib/` | Shared engine, imported as `@shared/*` (see `metro.config.js`) |
