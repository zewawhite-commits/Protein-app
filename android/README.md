# Nutivili for Android

A small app that opens the live site full screen in the phone's own Chrome, so voice, camera and Google sign-in behave as they do there.

Build: `ANDROID_HOME=<sdk> gradle assembleRelease` (Play needs `bundleRelease`).

Signing: put `storeFile`, `storePassword`, `keyAlias` and `keyPassword` in `android/signing.properties`. Never commit it or the key.

`public/.well-known/assetlinks.json` lists the signing certificates the site trusts; without a match Chrome shows an address bar.
It holds a test certificate now. When the Play listing exists, replace it with the certificate from Play Console (Setup > App signing).
