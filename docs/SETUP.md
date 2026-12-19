# Setup

## Personal mode (default)

No accounts or keys are needed. Run `npm install`. For the website, follow the [backend setup](BACKEND.md)
and run `npm run dev`. The phone app uses `npm run mobile`.

- Web data belongs to one browser at one address. `localhost:3000` and `localhost:3001` keep separate data, and clearing
  browser data deletes it. Use Settings > Backup.

## Online mode (optional)

The website uses Laravel and Rust with Supabase PostgreSQL for online work.
Check migration history before using the CLI to push later changes.
For a new project, apply the migrations in order and configure the app's environment. The website's cloud flag is optional.

Workspace announcements require [the announcements migration](../backend/supabase/migrations/20261220001000_announcements.sql)
followed by [the feed migration](../backend/supabase/migrations/20261220002000_announcement_feed.sql) and the updated Laravel API.
Use the same Supabase project for web and mobile. Personal mode saves announcements only on the current device.

Owners and admins publish, edit their own posts and moderate posts they can see. Drafts and scheduled posts are private
to the author until publication. Project audiences preselect assignees and meeting attendees. Review the selected names
before publishing. Team names reuse selections from earlier posts. Membership of either audience is saved with the post.
Opening a post records a read receipt. Acknowledgment requires a separate action. Expired posts move to Archived.
Signed-in apps check for newly visible posts every minute. Reminders and notifications are in-app only.
The private announcement-files bucket accepts attachments up to 10 MB each. Removing an attachment revokes reader access
but leaves the underlying object in storage.

| App | File | Variables |
| --- | --- | --- |
| Web | `frontend/web/.env.local` | `VITE_COHIVRA_CLOUD=1`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |
| Mobile | `apps/mobile/.env.local` | `EXPO_PUBLIC_COHIVRA_CLOUD=1`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

Existing web settings with the `NEXT_PUBLIC_` prefix still work. The corresponding `VITE_` values take precedence.
Keep secrets out of both prefixes. Restart the server after changing settings and rebuild before previewing.

Run `npm run dev` on port 3000 or `npm run dev -- --port 4000` on port 4000.
Choose **Log in** to switch to online mode. To start directly in online mode, use `npm run web:online` (port 3000).

Git ignores `.env.local`. Only the **publishable** key belongs in an app. Online mode shows the data in Supabase, not
the data saved on the device, and nothing is moved between them. Online files are limited to 50 MB.

## Mobile Google sign-in

Use the website's Supabase URL and publishable key in the mobile environment above.
Set `EXPO_PUBLIC_COHIVRA_CLOUD=1` and allow the exact URL `cohivra://auth/callback`
under **Authentication → URL Configuration → Redirect URLs** in that project.
Keep the existing website redirects and the Google OAuth client callback unchanged.
Remote builds need the same three public variables in their own build environment because
`.env.local` stays on the developer's computer.

Install a native Cohivra build with the current browser and crypto modules.
Expo Go cannot handle the custom callback. Choose **Continue with Google** and use the same
verified Gmail account as on the website. Pick a workspace if asked. Open **Projects**,
select the project, then **QA tickets → All statuses** to include completed issues.
Use **Settings → Switch workspace** to change workspaces when several are available.
The sign-in screen also offers **Use files on this device** for separate personal data.

## Document downloads

| Format | What to expect |
| --- | --- |
| Word (.docx) | Keeps text, tables, pictures and most formatting. |
| PDF | One font. Some symbols and non-Latin alphabets may be missing; use Print for those. |
| OpenDocument (.odt) | Keeps text, tables and pictures; some spacing is simplified. |
| Rich Text (.rtf) | Keeps text, tables and pictures; fonts and colors are simplified. |
| Web page (.html) | Keeps almost everything in one file. |
| Markdown (.md) | Text structure only. Not every reader shows the embedded pictures. |
| Text (.txt) | Words only. |
| Data (.json) | The exact document structure, for software. |

Import reads .docx, .html, .md, .txt and .json. Complex Word layouts are simplified.

## Accounts

| Service | State |
| --- | --- |
| GitHub | CLI signed in as `regine032104` (active). Nothing pushed. |
| Supabase (website) | [regine032104's Project](https://supabase.com/dashboard/project/etkpjntdsnghbfaxmtev) in regine032104's Org. The previous project `fphmricxkydhlxntrimk` remains separate. No old records were copied. |
| Figma | Connector signed in as `reana`; seats are "View" on Starter plans. |
| Penpot | Connector present, but no Penpot file was connected through its MCP plugin. |
| Vercel | No connector or CLI available. |
| Expo / EAS | No connector or CLI sign-in available. |

Re-check the signed-in identity before creating or deploying anything.

### Inviting people

Settings > People > Invite by email. If the person already has an account they are added at once; if not, the invitation waits
and they join automatically when they sign up (or continue with a social account) using **that same email address**, once
the address is confirmed. "Email them" opens your own email program with a ready message. The link in it is the address the
app runs at, so it only works for others once Cohivra is on the internet.

### Google sign-in on the website

With the Supabase URL and publishable key in place, **Log in** can switch a local user to an online workspace.
The cloud flag only controls the default mode. Existing browser projects remain on that browser.

1. In [Supabase Authentication](https://supabase.com/dashboard/project/_/auth/providers?provider=Google), open Google and copy the callback URL for the project configured in the website.
2. In [Google Auth Platform](https://console.cloud.google.com/auth/clients?project=cohivra-518109), the **Cohivra Web** client uses `http://localhost:3000` and `http://localhost:4000` as JavaScript origins. Its only redirect URI is `https://etkpjntdsnghbfaxmtev.supabase.co/auth/v1/callback`. Use only the basic identity scopes (`openid`, email and profile). [Google's testing rules](https://support.google.com/cloud/answer/15549945?hl=en) exempt these sign-ins from the test-user list.
3. Enter the client ID and client secret directly in Supabase's Google provider settings, enable Google and save. Keep the secret out of the web app and source control.
4. In Supabase Authentication → URL Configuration, add `http://localhost:4000` to Redirect URLs. Keep existing production addresses. See [Supabase's Google guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [redirect URL guidance](https://supabase.com/docs/guides/auth/redirect-urls).
5. Open [Cohivra sign-in](http://localhost:4000/login?next=/projects), choose a verified Gmail account and create or join a workspace. Under Projects, create a project and reload to verify persistence.

## Sync checklist (online mode, needs two signed-in accounts)

- Sign up, confirm, create a workspace.
- Add the second account as member, then as viewer in another workspace.
- Change a task on the web and watch it update on a phone, then the reverse.
- Upload a file on each platform and open it on the other.
- Open minutes from the meeting list and check that saved notes and linked tasks are available.
- Delete an item and confirm it disappears on the other device (check Realtime delete events).
