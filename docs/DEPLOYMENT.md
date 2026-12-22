# Release procedure

## Before publishing

Run the checks from a clean checkout of the exact commit you will ship. The GitHub workflow runs on pushes and pull requests. It has read-only repository access and does not deploy.

```powershell
npm ci
npm run check
```

Check the database migration ledger against the repository. Verify backups and test restoration in staging first. Apply outstanding migrations in order with an authorized operator. In particular, the task quality migration adds optional severity, blocker notes and retest attribution. The task edit version migration protects conditional updates. Both preserve historical completions. On older schemas the app hides unsupported controls when existing task rows lack these columns. Upgrade all clients before enforcing retests on the shared database.

## Website

There are three supported configurations. Select one at build time. Every online client must point at the same Supabase project. Use the publishable key only. Never give a browser or mobile build the service role key, a Google client secret, a signing key or a Laravel app key.

### Vercel with direct Supabase access

Set the root to `frontend/web`, include sources outside the root, run `npm ci` and `npm run build`, and serve `dist`. Set `VITE_DIRECT_SUPABASE=1`, `VITE_COHIVRA_CLOUD=1`, `VITE_PASSWORD_LOGIN=0`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Leave `COHIVRA_API_ORIGIN` unset. This uses the same authenticated client and database policies as Android. A failed write never switches transports automatically.

Allow the exact production site origin in Supabase Authentication redirect URLs. Retain the exact Android redirect `cohivra://auth/callback`. Google should return to Supabase's HTTPS auth callback. Set `COHIVRA_WEB_ORIGIN` to the production origin and run `npm run check:google` from the repository root. This starts authorization without handling user credentials. Complete a real Google sign-in on both platforms, reload and verify the same workspace before inviting others.

### Combined container

Build the root Dockerfile with the public build arguments `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. It packages the React client, Laravel and the Rust engine. Run it behind HTTPS with a persistent, randomly generated Laravel `APP_KEY` supplied by the host's secret store. The key must be a base64-encoded 32-byte value prefixed with `base64:`. Use internal port 8080 and health path `/api/v1/health`. An anonymous GET of `/api/v1/data/tasks` must return 401. Check a deep link and a signed-in workspace snapshot as well. Keep the previous image available for rollback.

### Vercel with a hosted Laravel API

With a verified hosting origin, remove `VITE_DIRECT_SUPABASE` and set the API origin in the same deployment. Validate the candidate before promotion.

Deploy the [Laravel API and Rust engine](BACKEND.md) first. Use an HTTPS service under the team's control. Confirm that GET /api/v1/health returns JSON with api equal to cohivra, engine true and configured true.

Set the Vercel project root to frontend/web, keep workspace sources available outside that root, and use the Vite build and dist output. Set COHIVRA_API_ORIGIN to the trusted HTTPS origin alone, without credentials, path, query or fragment. This service receives bearer tokens. The [Vercel configuration](../frontend/web/vercel.ts) fails closed without the origin and routes API requests ahead of the single-page app. Do not use a browser-provided destination. Set the public Supabase variables described in [setup](SETUP.md) and allow the approved staging and production redirects. A local personal preview needs no hosting credentials.

Check health again through the hosted website, sign in from a clean browser, and reload a deep link into a test workspace. Run the [acceptance checklist](RELEASE-READINESS.md) before promotion. Monitor sign-in failures, API errors and sync failures without logging message bodies or authorization headers. Keep the previous build and database backup available. Pause rollout if writes fail. Roll back clients only after checking compatibility with the retest trigger.

## Android APK for direct distribution

Use the existing Cohivra Direct key under `%LOCALAPPDATA%\Cohivra\Signing\Direct`. Back up this private directory securely, separate from the APK. Anyone holding it can sign updates. Never upload it to source control. The release script verifies the signing certificate against `direct.der`, checks alignment and validates the package, build number and both ARM architectures.

From PowerShell with the native Android project and dependencies already prepared, run the following command with a higher version code for every update.

```powershell
./apps/mobile/scripts/direct-apk.ps1 -VersionCode 3
```

Set `COHIVRA_ANDROID_PATHS` to a trusted short-path Gradle init script if needed. Share only the verified APK and checksum in `dist/android`. A preview build signed by another key cannot be updated in place with this APK. Preserve any device-only work before considering a change of installation. The separate staging app can stay installed.

## Optional Google Play upload build on Windows

Use a disposable release checkout. Install dependencies and run the Expo Android prebuild from apps/mobile if the generated Android project is absent. Set production app variables for the same Supabase project as the website. Use the existing Play upload identity. Never commit the keystore or its credentials.

Set these process environment variables before running npm run release:android from the root.

| Name | Value |
| --- | --- |
| COHIVRA_SIGNING_PROPERTIES | Absolute path outside the repository to the existing private Java properties file containing storeFile, storePassword, keyAlias and keyPassword. Use forward slashes for Windows paths. Relative keystore paths resolve from this file. |
| COHIVRA_UPLOAD_SHA256 | Public SHA-256 fingerprint from the Play upload certificate, with or without colons |
| COHIVRA_VERSION_CODE | Integer greater than the installed and last uploaded versions |
| COHIVRA_ANDROID_PATHS | Optional path to a trusted short-path Gradle init script on Windows |

The command builds and verifies an AAB locally. It performs no upload. Use the verified bundle for an internal Play test. A locally installed preview APK is signed separately. Preserve local data and test the production signature on a suitable device without removing the user's installation.

## Expo EAS

Run from `apps/mobile`, signed in to your own Expo account.

```powershell
npx eas-cli@latest login
```

```powershell
npx eas-cli@latest init
```

For online mode, add the three `EXPO_PUBLIC_` variables from `SETUP.md` to the EAS `preview` and `production` environments. Then:

```powershell
npx eas-cli@latest build --profile preview --platform android
```

- **Android:** the preview profile produces an APK. Open the build link on the phone and install it.
- **iOS:** internal distribution needs a paid Apple Developer account and registered devices; TestFlight uses the `production` profile and `eas submit`.
- Before the first store build, confirm the identifier `com.regine032104.cohivra` and replace the placeholder icons in `apps/mobile/assets`.
