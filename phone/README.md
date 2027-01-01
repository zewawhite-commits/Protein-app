# Nutivili for iPhone and Android

The same screens as the website, kept on the phone, with the phone's own reminders, steps, voice, sharing and sign-in (`src/native`).

- Build the screens and copy them into both projects: `npm run build:app` (needs Node 22.13+ and the two public `VITE_SUPABASE_*` values).
- Android: `cd phone/android && ./gradlew bundleRelease`. Signing details go in `phone/android/signing.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Never commit it or the key.
- iPhone: open `phone/ios/App/App.xcodeproj` in Xcode 26 or later, choose the team, then Product > Archive.
- Tests on pretend phones: `.github/workflows/phone-apps.yml`. They use the app, close it and wait for the reminder.

`public/.well-known/assetlinks.json` lists the Android certificate the site trusts, so shared links open in the app.
It holds a test certificate. When the Play listing exists, replace it with the one from Play Console (Setup > App signing).
