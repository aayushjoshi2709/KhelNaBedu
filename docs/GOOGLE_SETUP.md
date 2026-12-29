# Google sign-in, ads, and the Android and web builds

As of 29 December 2026. Google's pages were read through a summarising tool, so
where the wording on screen differs, follow the screen. No Google console was
opened. On an Android 17 emulator the release build opened and the Google button
showed Google's own screen; a full sign-in needs your client IDs. Only the
sign-in screen of a release build has been tried.

## Where things stand

| | Web (khelnabedu.com) | Android |
|---|---|---|
| Google sign-in | Code is ready. Needs a client ID | Google's own account sheet. Needs the same web client ID, plus an Android client in Google Cloud |
| Google ads | None, and no placeholders on the published site | Switched off (`ADS_ENABLED` on the server). AdMob is wired with Google's sample IDs, so test ads show when on |
| Build | Built and published on every push to `main` | Built by hand, see below |

## Your steps, in order

Use one Google account for everything (Cloud, AdMob, AdSense, Play).

### Sign-in (free, about 15 minutes)

1. [console.cloud.google.com](https://console.cloud.google.com): make a project.
   **Google Auth Platform → Get started**: app name KhelNaBedu, your support
   email, audience **External**. Then **Audience → Publish app**.
2. **Clients → Create client → Web application.** Authorised redirect URI,
   exactly: `https://khelnabedu.com`
3. **Create client → Android**, in the same project. Package
   `com.khelnabedu.app`, SHA-1:
   `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
   This is the test key that builds made on this Mac are signed with. It is
   public (it ships inside Expo), so anyone can sign an app with it: use it for
   testing and **delete this client before launch**.
4. Send the **web** client ID to Claude. It is not a secret. It goes on the
   server as `GOOGLE_CLIENT_IDS`. The Android client only has to exist; its ID
   is not used anywhere.
5. GitHub → repository **Settings → Secrets and variables → Actions →
   Variables**: add `GOOGLE_CLIENT_ID_WEB` = the web client ID. It must be a
   Variable, not a Secret. Then **Actions → Deploy → Run workflow**.

### Android ads (free)

6. [admob.google.com](https://admob.google.com): country India (cannot be
   changed later), your name and address exactly as your bank has them.
7. **Apps → Add app → Android**, "not listed on a store". Make three ad units:
   banner, interstitial, and one for the long ad. Send Claude the app ID
   (`ca-app-pub-…~…`) and the three unit IDs (`ca-app-pub-…/…`).
8. **Settings → Test devices**: add your own phones. Never tap real ads in your
   own app; it can get the account suspended.

### Google Play

9. [play.google.com/console](https://play.google.com/console): US$25 once, a
   card that allows international payments, ID check, and a real Android phone
   to verify. Your name and developer email are shown publicly.
10. Privacy policy and terms of use. Claude can draft them; you check them. They
    must say what is collected, including by Google's ad SDK, and how to delete
    an account.
11. Store build (an `.aab` file), with a free Expo account. See "Play bundle".
    Then create one more Android client for its upload key's SHA-1
    (`npx eas-cli@latest credentials`).
12. In Play Console create the app and fill in the listing and **App content**:
    privacy policy, ads = yes, advertising ID = yes, a test login, content
    rating, audience 13+ or 18+, data safety, and the account deletion link
    `https://khelnabedu.com/delete-account`.
13. **Closed test: at least 12 people opted in for 14 days in a row.** Only then
    can a new personal account publish. Allow three weeks or more. Google signs
    what Play installs with its own keys: copy **every** SHA-1 from Play
    Console's app signing page (there may be three) and make an Android client
    for each, or Google sign-in fails for your testers.
14. Publish, then in AdMob link the app to its Play listing and verify
    `app-ads.txt`. Real ads are limited or missing until that and AdMob's review
    pass.

### Web ads

15. AdMob does not serve websites. Apply at
    [adsense.google.com](https://adsense.google.com) for `khelnabedu.com` after
    the privacy pages are up. It takes days to weeks, and a site that is mostly
    a sign-in screen may be refused.
    Full-screen ads in a web game also need Google's "H5 Games Ads", which it
    may refuse.

### Getting paid

Google posts a PIN to your address at US$10 and pays to your bank from US$100.

## Code Claude still has to do

Ads are switched off (`ADS_ENABLED` in `deploy/k8s/server.yaml`). Items 1 and 4,
and your AdMob IDs in the build, come before switching them on.

1. The long ad is a "rewarded interstitial" with no intro screen or reward,
   which AdMob does not allow. **No AdMob format can force 30 seconds.** Choose:
   a normal skippable full-screen ad, or an opt-in ad that pays coins.
2. Try again when an ad fails to load.
3. Privacy and terms pages, accepted before chat or voice, and a way for you to
   see reports (Play requires this for apps with chat).
4. Hide "Remove ads ₹99": the server refuses every purchase today.
5. Add `app-ads.txt` with your AdMob publisher line.
6. Web: add AdSense once approved. Until then the published site shows no ads.
7. The Google button needs Google's standard multicolour G.

## Build commands

**Web** is published by every push to `main`.

**Android test APK** (talks to khelnabedu.com; for testers, not for Play). Put
`EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB=<web client id>` in `app/.env.local`, connect a
phone or start an emulator, then from `app/`:

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
npx expo prebuild --clean -p android
npx expo run:android --variant release
```

The APK is `app/android/app/build/outputs/apk/release/app-release.apk`.

**Play bundle**, from `app/`:

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest env:set --name EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB --value <web client id> --environment production --visibility plaintext
npx eas-cli@latest build -p android --profile production
```

In `eas.json` set `cli.appVersionSource` to `remote`, and in the `production`
profile `environment: production` and `autoIncrement: true`. For real ads, set
`EXPO_PUBLIC_ADMOB_BANNER_ANDROID`, `…_INTERSTITIAL_ANDROID` and
`…_LONG_ANDROID` the same way; any left unset shows test ads and earns nothing.
The AdMob **app** ID goes in `app/app.json` (`androidAppId`).

## Traps

- After changing a client ID or the AdMob app ID, run `prebuild` again.
- `prebuild` deletes `app/android/`. Keep no release key in it.
- Keep `extraProguardRules` in `app/app.json`. Without it, shrinking removes
  part of the ads library's database and every release build crashes on launch.
- Expo's build service does not read `app/.env.local`; set Expo variables.
- A store build cannot install over the test APK: uninstall that first.
- Web sign-in works only at `https://khelnabedu.com`, not the sslip.io address.
- `redirect_uri_mismatch` on the web: the redirect URI is not exactly right.
  "Sign-in did not work" usually means the client ID is missing from
  `GOOGLE_CLIENT_IDS`.
- Android: if the sheet closes after you pick an account and nothing happens, or
  it says it did not work, the SHA-1 of that build is usually not registered.
  `adb logcat -s KhelGoogleSignIn` shows what Google answered.
