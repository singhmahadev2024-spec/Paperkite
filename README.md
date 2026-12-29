# Paperkite

Offline document scanner. Licensed under Apache-2.0. Progress is tracked in [PLAN.md](PLAN.md).

## Web app
    cd web
    npm install
    npm run dev      # open the printed address
    npm test         # unit tests
    npm run build    # static site in web/dist

Browser check: `npx vite preview --port 4173` in one terminal, `node e2e/flow.mjs` (also tools, text, scan, app, library, a11y, languages) in another (needs Chrome). The scan test needs `CAMERA=page.y4m`.

## Android app
GitHub Actions (`.github/workflows/android.yml`) builds a test APK on every push: open the run and download `paperkite-apk`.
To build it yourself: `(cd web && npm ci && npm run build) && android-shell/copy-web.sh && gradle --project-dir android-shell assembleDebug` (JDK 21, Gradle 9.6, Android SDK 36).

## Native Android app
A separate Kotlin and Compose app in `android/` that installs beside the one above. GitHub Actions (`.github/workflows/android-native.yml`) builds it, runs the tests on an emulator and uploads `paperkite-native-apk`.
To build it yourself: `(cd web && npm ci) && gradle --project-dir android assembleDebug` (the text reading data comes from the web app's packages; Android SDK 37).
What it does and what is still missing is listed in [PLAN.md](PLAN.md).
