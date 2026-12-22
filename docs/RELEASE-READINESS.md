# Cohivra release review

21 December 2026 · Website and Android · Local release candidate

**Decision — Internal testing can continue. Hold public release.** A private website and Android preview are running against an isolated local database. Hosted HTTPS testing, Google sign-in on the deployed builds and Play signing verification remain open. The two task migrations are live. No public website or store release was made.

## Private staging rehearsal

21 December 2026 · Uncommitted working tree based on `8155b7d` · Brave on Windows and physical vivo Y20s

The website at `http://127.0.0.1:4400/login` uses Laravel, Rust and an isolated Docker Supabase stack. The Android preview **Cohivra Staging** (`com.regine032104.cohivra.staging`, 1.0.0, build 1, development signature) reaches the same stack over a paired ADB reverse tunnel. It coexists with the regular app. Test data is synthetic. The working files in `tmp/private-stage` are local only. See `Access.md` there for restart instructions.

| Test | Result |
| --- | --- |
| Two accounts and devices | The owner assigned a task through the website API. The member saved Done on the vivo. The open browser updated without reloading. Exactly one new version preserved the member and due date. |
| QA ticket | Changing severity on the phone appeared on the website. The website's blocker appeared in the open Android ticket. Cancelling retest kept the ticket open. Confirmation cleared the blocker and displayed the correct tester on both devices. |
| Authentication | Four synthetic accounts used email sign-in. Session refresh and Android cold start passed. Google OAuth and production callbacks were outside this local setup. |
| Phone screens | The physical phone showed the scheduled meeting and its time, a targeted announcement, the owner's test chat message and a submission notification. |
| Access and data | Viewer task writes, stale edits and unrelated-account access were denied. Checked chat, meetings, notification privacy, shared document edits, project archive and restoration. The storage client transferred PDF and PNG bytes both ways and denied outsider downloads. The native file picker still needs a separate check. |
| Announcements | Verified draft visibility, scheduled publication, recipient restrictions, history, receipts, comments and rejection of duplicate or outdated acknowledgments through the staging clients. |
| Connection failures | A low-level test missed a write made before the database subscription was ready. After readiness, delivery passed. Browser reconnect recovered without reload. Interrupting a browser write exposed an inaccessible alert behind Ticket details. The updated dialog displayed the warning, restored the previous value and allowed exactly one manual retry. Keep first-connection timing in the hosted regression plan. |
| Recovery | Restored a database backup into a separate test database and checked representative counts. This covered storage metadata only. Restoring the object contents and rolling back a hosted deployment remain untested. |

After the dialog fix, the failed-save and retry sequence passed at 1366×768 and 360×800. The staging website smoke checks and root `npm run check` passed again. The build still warns about large chunks.

The initial Docker setup exposed development ports on all interfaces briefly before test accounts were created. It was stopped. The replacement publishes only the staging gateway on loopback. The website, API and database gateway were checked on `127.0.0.1`. The staging-only Laravel exception accepts just `http://127.0.0.1:55321` in the `local-staging` environment. The regular HTTPS requirement remains in force.

## Retest results

| Check | Result | Scope |
| --- | --- | --- |
| Automated suite | Passed | 128 checks plus Laravel API checks. Type checks, web and mobile lint and the web production build passed. |
| Clean web build | Passed | Exported the staged sources into a separate empty directory, installed dependencies from the lockfile with npm ci offline and built the website without local environment files. |
| Website | Passed | 16 routes at 1366×768, 768×1024, 360×800 and 320×640. All 64 loads passed basic content, browser error, HTTP error and width checks. Dashboard and Reports fit at desktop size. |
| Manager rehearsal | Passed | Isolated local project, task blocker saved and visible after navigation, critical ticket created with the QA template. Cancelling retest kept the ticket open. Confirming it updated the report to 1/1 QA resolved while the task remained 0/1. |
| Documents | Passed locally | Opened the project folder, uploaded a text file and verified it remained after reload. The previous inconclusive folder check is resolved. |
| Physical vivo Y20s | Passed | Built and installed the Android arm64 preview over Wi-Fi. The existing session remained signed in. All projects showed 29 tickets, 0 open and 0 open urgent. TANAW showed 25 tickets and its report showed 172/172 tasks complete and 25/25 QA resolved. The QA-only project showed 4/4 resolved. |
| Local API | Passed | The health endpoint through localhost returned configured and engine available. Web and native client tests covered conditional task writes with a simulated upstream. PGlite checked 19 database scenarios and 22 notification scenarios. |
| Release guards | Passed negative checks | Missing signing settings stopped the release script and Gradle. The verifier rejected a preview APK. The web hosting tests rejected missing, malformed and placeholder origins. No production signature or hosted API was available for a positive check. |
| Initial page weight | Passed basic check | The 64 route loads did not request PDF or grammar WASM assets. The production build still warns about large chunks. Measure editing, exporting and startup under network throttling before launch. |

In addition to the 41 database and notification checks, the suite comprises 52 shared, 4 editor, 5 mobile, 24 website and 2 Rust checks. Run npm run check at the repository root. The workflow includes both mobile lint and tests.

The browser sweep covered Dashboard, Projects, Tasks, QA tickets, Announcements, Meetings, Meeting minutes, Documents, Calendar, Timeline, Reports, Settings, Notifications, Team, Login and Welcome. These were smoke checks. Phone browser dimensions do not prove native app behavior. The initial phone review was read-only. The follow-up used one disposable project and ticket.

## Live database check

Applied [task quality](../backend/supabase/migrations/20261220005000_task_quality.sql) and [edit versions](../backend/supabase/migrations/20261221001000_task_edit_version.sql) together through the Supabase SQL editor. The live database had no Supabase migration ledger. Reconcile the schema before using a CLI migration push. Replaying either script would attempt to recreate existing objects.

Verified five columns, two enabled triggers and realtime publication of tasks. All 201 existing items remained complete, including 29 QA tickets. All started at version 1 with no invented blocker, severity or retest history. A transaction using a temporary table verified blocker trimming, version increments, rejection of a stale write and the retest requirement, then rolled back. After a cold start, the vivo showed 29 tickets overall, 25 for TANAW and the new severity controls.

## Two-way sync on the live workspace

The physical vivo created a temporary project and an unassigned Minor ticket. The local website showed the new ticket without a reload. Web edits to severity and blocker arrived on Android. A severity edit from Android arrived in the web detail dialog.

The first Android retest exposed a stale blocker field when opening Edit. Updated the Android ticket editor and installed a new preview. With both editors open, the blocker changed on the website and appeared in the phone input. Editing it on the phone updated the open website input. This covered one account on two devices. Cross-account permissions and production hosting still need separate checks.

## Changes to verify on hosted builds

- Project progress distinguishes delivery tasks and QA. Only an explicit archive action hides a completed project. Both platforms count only unresolved urgent tickets and use shared priority and completion ordering.
- Mobile creation keeps assignment, due date, requirements and priority under optional Details. Both clients support the QA template, severity, blocker reasons and confirmation before closing high-impact tickets. Blocker reasons clear on completion. Reopening clears the retest record.
- Saving and refresh errors now surface in the workspace. Retry refreshes the latest data without automatically replaying a failed write. A task edit with an outdated version is rejected. This does not provide a general offline outbox or automatic conflict merging.
- Sample projects are available in local demo settings. Announcements offer in-app delivery. The mobile task view remains list-only.
- Upgrade clients together. Rehearse concurrent edits and retest confirmation with separate staging accounts.
- The [hosting configuration](../frontend/web/vercel.ts) requires the trusted Laravel origin. The [Android release command](../apps/mobile/scripts/release.ps1) needs the existing upload key configuration and certificate fingerprint. See the [deployment procedure](DEPLOYMENT.md). Never upload the vivo preview to Google Play.

## Final acceptance checklist

Use disposable staging accounts and projects. Record the commit, build, tester, device and result for each item.

- [ ] Rebuild the reviewed release commit with production settings and verify the hosted API and signed AAB.
- [ ] Sign in with Google on the hosted website and release Android app. Verify cancellation, session renewal, restart, logout and account switching.
- [ ] Have a manager assign a task on web. Have a member complete it on Android. Verify web updates once, with the right owner, dates and status. Repeat in reverse with a QA ticket.
- [ ] Reopen a completed urgent ticket and close it after a retest. Confirm both clients show 0 → 1 → 0. Archive and restore a disposable project and check that its overdue items return exactly once.
- [ ] Test restricted members and an unrelated account. Confirm they cannot view or change private projects, files, chat or targeted announcements outside their permissions.
- [ ] Upload a PDF and image on web and open them on Android. Repeat in reverse. Check drafts, scheduled announcements, acknowledgments, meeting times, chat and in-app alerts with two accounts.
- [ ] Interrupt connectivity during a save, reconnect and check for lost changes, duplicate items and conflicting edits. Verify the user sees a clear recovery action.
- [ ] Check text scaling, keyboard overlap, light and dark themes, screen reader labels and slow-network startup on a second Android device. Test iOS separately if in scope.
- [ ] Rehearse backup restoration, deployment rollback and error monitoring. Record outstanding issues and the release owner's decision.
