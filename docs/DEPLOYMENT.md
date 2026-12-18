# Deployment

Nothing here has been run. Each step publishes or creates something and needs the owner's approval.

## GitHub

```powershell
gh repo create regine032104/cohivra --private --source . --remote origin --push
```

Commit first. Check `git status` so no `.env` file is included.

## Vercel

For signed-in workspaces, deploy the [Laravel API and Rust engine](BACKEND.md) first.
The Vite build produces static files. The hosting server handles API routing and deep links.
For signed-in use, put the following rule first in the `rewrites` array of `frontend/web/vercel.json`,
replacing the example origin with the trusted HTTPS address of your Laravel service.
The destination receives user access tokens.

```json
{ "source": "/api/v1/:path*", "destination": "https://api.example.com/api/v1/:path*" }
```

1. Sign in to your own Vercel account and import `regine032104/cohivra`.
2. Set **Root Directory** to `frontend/web`, select Vite and use `dist` as the output directory.
   Include workspace source files outside the root directory so Vite can resolve the shared packages.
3. Personal mode needs no variables. Visitors then get their own empty Cohivra saved in their browser; they do not see
   your work (send them a view-only page for that). For online mode add the three variables listed in `SETUP.md`.
4. Deploy a preview, test it, then promote to production.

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
