# Cohivra release review

19 December 2026 · Website and Android · Current local working tree

**Decision — Continue internal testing. Hold the public website and Google Play release.** The core project workflow worked locally. Production routing, Android signing and a reproducible release build still need evidence. Resolve the urgent counter discrepancy before managers rely on it.

The review used a local web production build, signed-in localhost and the installed Android app on a physical vivo Y20s over Wi-Fi. Write tests ran in an isolated browser with sample data. Live checks used existing sessions and read-only navigation. No team records, cloud settings or installations were changed. No iOS build was tested.

## What passed

| Area | Evidence | Limit |
| --- | --- | --- |
| Automated checks | 123 checks passed, plus Laravel API checks. Type checks, web and Android app lint, and web production build passed. | Database checks used local PGlite. Laravel used a simulated upstream. |
| Responsive website | 16 routes at 1366×768, 768×1024, 360×800 and 320×640. All 64 loads passed checks for blank pages, page errors, HTTP errors and horizontal overflow. Desktop Dashboard and Reports fit the viewport. | Smoke checks only. Phone browser sizes do not exercise the native app. |
| Manager workflow | Created a project, added an overdue task, confirmed a comment survived reload, started the task, submitted late and marked it done. Progress reached 1/1. Created a QA ticket, opened its editor, scheduled a meeting and checked the report. | Isolated web session. No invitations or messages sent to the team. |
| Live TANAW access | Web and Android each showed 25 TANAW tickets and 29 across projects. Both showed TANAW-198, Detection, as Done, Medium, due Nov 20. Android search narrowed to one ticket. Back kept the search and clearing it restored 25. | Matching reads from existing sessions. Two-way changes and fresh login remain unverified. |
| Connectivity | Both clients reference the same Supabase project. Google is enabled. The local API health response reported configuration and the Rust engine available. | Production domain, callbacks and signed release sessions remain unverified. |

### Test coverage

The automated total comprises 51 shared, 4 editor, 22 web, 2 Rust, 18 database, 22 notification and 4 native app checks. Coverage includes workspace isolation, member permissions, chat, attachments, scheduling and announcement visibility. The native Google tests simulate the browser exchange. Run mobile tests and lint separately because the root check currently omits them.

```powershell
npm.cmd run check
npm.cmd run lint -w @cohivra/mobile
npm.cmd test -w @cohivra/mobile
```

Web routes covered Dashboard, Projects, Tasks, QA tickets, Announcements, Meetings, Meeting minutes, Documents, Calendar, Timeline, Reports, Settings, Notifications, Team, Login and Welcome. One follow-up browser check could not reliably select the project folder in Documents. Folder opening and file transfer need a manual retest. This is an inconclusive test, not a confirmed product defect.

## Release blockers

| Owner | Finding | Required evidence to clear |
| --- | --- | --- |
| Web and backend | The signed-in website uses relative `/api/v1` requests. The current [Vercel configuration](../frontend/web/vercel.json) excludes API requests from the page fallback and contains no API proxy. Local Vite routing does not ship with static files. | Deploy Laravel with the Rust engine in staging. Configure a trusted HTTPS route using the [deployment instructions](DEPLOYMENT.md) or an equivalent hosting proxy. Confirm the staging domain returns JSON from `/api/v1/health` with configuration and engine available. Sign in from a fresh browser and load a workspace. |
| Android release | The local release APK passed signature inspection with signer `CN=Android Debug`. The generated Gradle release configuration uses the debug key. | Produce an Android App Bundle with a protected release upload key, correct production settings and an appropriate version code. Validate installation and updates through a Play internal test. A differently signed app cannot replace the debug build directly. Protect unsynced drafts and use a separate test device or variant first. |
| Release owner | The tested working tree includes untracked mobile and web screens, shared chat and announcement code, and migrations for announcements, feed, task completion time and workspace chat. Deploying the current commit alone could omit them. | Review and include intended sources and migrations. Exclude secrets, temporary files and build outputs. Build from a clean checkout of one reviewed commit. Compare migration history before applying anything and verify a rollback plan. |

## Defects and decisions

### High — Android counts completed tickets as urgent

Open QA tickets on both clients with all projects selected and clear the search. The website showed **29 total, 0 open, 0 urgent**. Android showed **29 total, 0 open, 1 urgent**. The [Android summary](../apps/mobile/src/components/Tickets.tsx#L29) counts every urgent ticket. The [web summary](../frontend/web/src/app/tickets/page.tsx#L75) excludes completed ones. There is no evidence of a missing ticket here.

Use one shared summary rule and label the metric **Open urgent**. In a test workspace, start with a completed urgent ticket, reopen it and close it again. Both platforms should show 0 → 1 → 0. Repeat with a project filter and search applied.

### High risk to verify — Archived projects on Android Home

The [website phone view](../frontend/web/src/components/PhoneHome.tsx) scopes dashboard work to active projects. [Android Home](../apps/mobile/src/app/(tabs)/(overview)/index.tsx) uses the full project collection. This is a code review finding. No live project was archived during testing.

In staging, archive a project containing an overdue task. Its card and overdue item should disappear from both Home screens. Restore it and verify each returns once. Share the active-project rule if the results differ.

### Medium — Project completion can be misread

The rehearsal project reached **100%** with one completed task. Opening one QA ticket changed progress to **50%**. Reports showed 1/2 tasks including QA, 0/1 QA resolved, one meeting and zero overdue. The arithmetic is consistent but a manager could mistake an open defect for unfinished delivery work.

Show **Tasks completed 1/1** and **Open QA 1** side by side. If keeping the combined bar, label it **Work items including QA** everywhere. Require review of unresolved critical defects before approving release.

## Product recommendations

| Decision | Recommendation |
| --- | --- |
| Keep | Keep phone tasks list-only, the single Create menu, Team Hub, project search and the ability to return to filtered results. |
| Add first | Put optional assignee, deadline and priority under Details in Android task creation. The current form takes title and project and defaults to Medium. Make unassigned or blocked work easy to find. |
| Improve QA | Use a short ticket template for steps, expected result, actual result, environment and build. Distinguish severity from scheduling priority. Require a retest before closing high-impact issues. |
| Simplify | Remove closed tickets from urgent counters and avoid ambiguous progress figures. Keep sample projects in an explicit demo mode. Show whether data is local, syncing, saved or waiting to retry. |
| Defer | Keep in-app announcement notifications. Hide unsupported delivery options until email and push work end to end. Confirm whether verified Gmail-only access fits the team before inviting school or company accounts. |
| Engineering | Include mobile lint and tests in CI. Measure initial load on slow Wi-Fi. The main bundle is about 651 KB minified, PDF assets exceed 800 KB each and the grammar engine is about 20.6 MB uncompressed. Verify heavy assets load only when needed. |

## Final acceptance checklist

Use disposable staging accounts and projects. Record the commit, build, tester, device and result for each item.

- [ ] Rebuild from a clean checkout and clear all three release blockers.
- [ ] Sign in with Google on the hosted website and release Android app. Verify cancellation, session renewal, restart, logout and account switching.
- [ ] Have a manager assign a task on web. Have a member complete it on Android. Verify web updates once, with the right owner, dates and status. Repeat in reverse with a QA ticket.
- [ ] Verify the urgent counter and archive scenarios above. Check reports against the same data.
- [ ] Test restricted members and an unrelated account. Confirm they cannot view or change private projects, files, chat or targeted announcements outside their permissions.
- [ ] Upload a PDF and image on web and open them on Android. Repeat in reverse. Check drafts, scheduled announcements, acknowledgments, meeting times, chat and in-app alerts with two accounts.
- [ ] Interrupt connectivity during a save, reconnect and check for lost changes, duplicate items and conflicting edits. Verify the user sees a clear recovery action.
- [ ] Check text scaling, keyboard overlap, light and dark themes, screen reader labels and slow-network startup on a second Android device. Test iOS separately if in scope.
- [ ] Rehearse backup restoration, deployment rollback and error monitoring. Record outstanding issues and the release owner's decision.
