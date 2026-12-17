# Cohivra usability review · 18 December 2026

The palette comparisons below record the earlier review. The later design reference established Emerald and charcoal as the default across web and mobile. See the [current design system](DESIGN.md).

## Decision

Show the next decision a person can make. Keep the project list for comparing deadlines and owners, the board for moving work between states, and the editor for recording evidence. A workspace record keeps its ID as the view changes.

The local Next.js app and its existing data model were the baseline. The first navigation and spacing pass preceded the request for a standards comparison. The evidence below guided the subsequent workflow pass. The acceptance tests in the tables are ways to check the recommendations. The last section records the tests actually performed.

## Enduring principles

The H numbers below refer to the ten heuristics in [Nielsen Norman Group’s usability review guide](https://www.nngroup.com/articles/ten-usability-heuristics/). These are design judgments. The WCAG references below are testable criteria.

| Principle | Friction in Cohivra and change | How to test |
|---|---|---|
| H1 · Make state visible | Minutes creation gave little context about the resulting tasks. Show a result message, linked title, owner, deadline and completion. | Create, reload and repeat review. Confirm one linked task and the same owner. |
| H2 · Use familiar terms | MOM and a standalone percentage made people infer the section’s purpose. Use Meeting minutes, Due next and dates. | Ask someone to find tomorrow’s meeting and its minutes without explaining acronyms. |
| H3 · Give people control | Exporting directly can reveal comments or omit evidence. Offer a preview and a way back. Keep format selection and editor undo. | Cancel review and export. Check the draft and task count. |
| H4 · Stay consistent | The same destination appeared in a sidebar, banner and action row. Use one desktop navigation group, consistent headings and right-aligned date filters. | Follow a deep link and inspect the current destination. Repeat on a phone using the bottom bar. |
| H5 · Prevent mistakes | A misspelled mention can yield an unassigned task. Show parsed owners, due dates, destination project and any completion changes before commit. | Type an unknown name, select a real member and check the created task. Review again. |
| H6 · Support recognition | A person had to remember which exports keep annotations. Use Copy text only and show the image count on the actual export. | Compare a screenshot ticket with a text-only ticket before downloading. |
| H7 · Support different ways to work | Dragging across lanes and navigating a long editor are hard on a small screen. Keep status selects, direct row links, quick actions and Add image. | Change status without dragging. Check keyboard-only and touch input separately. |
| H8 · Remove distractions | Decorative scenery, greeting and total cards displaced today’s work. Put a bounded work list above summaries. | At phone width locate an overdue item, next due task, meeting and QA ticket without opening a secondary report. |
| H9 · Explain recovery | Empty results and missing records can resemble data loss. Keep clear filters, back links and retry feedback. | Search for an impossible title, clear it and open an invalid ticket ID. |
| H10 · Put help near the task | The action grammar was hidden under export tools. Show the checklist rule beside Review action items. | Try a blank list, then add a bullet, choose an owner and submit. |

### Accessibility checks

| Official reference | Application and reason | Acceptance check |
|---|---|---|
| [WCAG 2.2 1.3.1](https://www.w3.org/TR/WCAG22/#info-and-relationships) and [1.4.1](https://www.w3.org/TR/WCAG22/#use-of-color) | Table headings, text status, explicit urgency, and screenshot notes keep meaning independent of color. | Read row headers with a screen reader. Check that status and priority remain legible in grayscale. |
| [1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum) and [1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast) | Muted text, state labels, focus rings and form boundaries need separate checks. | Aim for 4.5 to 1 for ordinary text and 3 to 1 for large text and necessary non-text cues. Sample light, dark and custom accents including hover. |
| [1.4.10](https://www.w3.org/TR/WCAG22/#reflow) | Meetings, tasks, project lists and QA rows reflow. The board stays horizontal where lane position matters. | At 320 CSS pixels check every action, long names, and date values. Repeat with browser zoom and larger text. |
| [2.1.1](https://www.w3.org/TR/WCAG22/#keyboard), [2.4.7](https://www.w3.org/TR/WCAG22/#focus-visible) and [2.4.11](https://www.w3.org/TR/WCAG22/#focus-not-obscured-minimum) | Hidden owner selects and sticky phone navigation can hide focus. Outline the parent control and reserve scroll space. | Tab forward and back through the editor, open and dismiss a modal with the keyboard, and verify the return target remains visible. |
| [2.5.7](https://www.w3.org/TR/WCAG22/#dragging-movements) and [2.5.8](https://www.w3.org/TR/WCAG22/#target-size-minimum) | Keep direct status changes on cards. Use larger touch controls. | Check 24 by 24 CSS pixels or an applicable exception. Confirm a single-pointer alternative for each drag, including reordering within a lane. |
| [3.3.1](https://www.w3.org/TR/WCAG22/#error-identification), [3.3.2](https://www.w3.org/TR/WCAG22/#labels-or-instructions) and [4.1.3](https://www.w3.org/TR/WCAG22/#status-messages) | Label the owner and due date and announce copy, count and creation outcomes. | Test an invalid date, zero matches and repeat submission with assistive technology. |

Use [Atlassian’s design-token guidance](https://atlassian.design/tokens/design-tokens/) to name colors by function and state. Cohivra keeps its own shared tokens for canvas, text, accent, danger and surface. Preview-specific roles cover navigation, selected destination, review, progress and completion. Changing an action token should leave warning text intact. Check that switching previews preserves every ticket, table column and filter. Keep the existing preference controls during comparison.

## Current product patterns

Each example is evidence of one product decision. The choices about defaults, limits and wording below are specific to Cohivra.

| Source | Product example | Cohivra decision and test |
|---|---|---|
| [Linear board layout](https://linear.app/docs/board-layout) | A collection can be viewed as a list or lanes. | Start the task board in List for comparing assignments and dates. Use Kanban for status changes. Filter once, switch twice and compare the record set, including equal titles. |
| [Atlassian Confluence action items](https://support.atlassian.com/confluence-cloud/docs/add-action-items-and-mentions/) | A mention can identify the person responsible for an action. | Keep action text in the minutes. Allow owner correction and dates in review. Check the task links back to the meeting and repeat submission adds nothing. |
| [Asana proofing](https://help.asana.com/s/article/proofing?language=en_US) | Feedback can be tied to the image it describes. | Keep the marked image and requested change in one ticket. Verify the picture, annotation and requested fix in the exported HTML offline. |

## Visual trend and palette decision

[Dulux’s 2026 forecast](https://www.dulux.co.uk/en/colour-inspiration/colours-of-year-2026-blue-colour-family) includes indigo blues. A borrows the direction. These are original screen colors chosen for contrast. A color forecast provides no usability evidence. The palettes remain URL-scoped previews with no change to saved appearance.

| Same live QA list | Navigation | Action | Table heading | Text | Review | Done |
|---|---|---|---|---|---|---|
| [A · Ink indigo](http://localhost:4000/tickets?palette=ink) | #222841 | #394FB3 | #F3F5F9 | #1C293B | #814A12 | #21616A |
| [B · Paper and plum](http://localhost:4000/tickets?palette=paper) | #F2EDE8 | #734261 | #F8F5F2 | #302830 | #744083 | #305D75 |

I recommend A. Its dark navigation anchors the left edge of a wide table, while the indigo button, amber review label and red urgent text have distinct jobs. B keeps the navigation lighter and uses a warmer background. Compare both with the same project and status selected. Preview switches do not save a preference.


## Page review and acceptance checks

The web routes below are working product screens unless marked gated. Rows include existing features worth keeping and recommendations for follow-up testing. H references point to the NN/g source above. A nested view appears separately where its purpose changes.

| Page and purpose | Friction | Keep or change · source | Acceptance check |
|---|---|---|---|
| Shared navigation · switch context | Duplicate destinations and oversized headings reduce working space. | Group desktop links by work area and retain five phone destinations. Use the same spacing, type and focus rules across screens. H4, H7, tokens | Reach every area from a narrow viewport and identify the active link with the keyboard. |
| Welcome · choose how to begin | A scenic sample competed with the first action. | Lead with entry to the product and real links to meetings, work and QA. H2, H8 | Open each entry link without loading any sample data. |
| Log in and invitation link · join a workspace | Empty artwork wasted space. Signed-out users lack account context. | Use a compact sign-in surface. Preserve local access, Google and the existing invitation gate. H1, H5 | Try an invitation while signed out. Check expired, accepted and wrong-account cases with test accounts. |
| Dashboard · decide what comes next | Totals could conceal an approaching deadline. Tickets are already task records. | Group the bounded queue by reason. Retain Create, Invite and secondary work links. Keep phone task controls. H1, H8 | Compare the queue with source dates and IDs. Check no data, midnight rollover and a late QA item. |
| Projects · compare active work | Cards make dates hard to compare. | Lead with rows and keep the optional cards and recent documents. H6, H8 | Open the same project from both views. Compare deadline and progress. |
| Project overview · plan and finish | Separate links for related information obscured next steps. | Group progress, deadlines, task and meeting creation, and report access. Route tickets to the evidence editor. H1, H4 | Open a QA deadline and a normal task. Finish the final task and check progress. |
| All tasks and project task list · compare work | Saturated cells obscured priority and date. | Default to List, with editable status and text priority. Keep search, calendar, owner filters and add controls above the work. H6, Linear | Compare two assignees and change a status by keyboard. |
| Kanban · move work through states | Dragging is harder on a phone or keyboard. | Keep lanes as a second view of the same filtered tasks. Retain direct status selection. H7, WCAG 2.5.7 | Switch views, move one task, then confirm the same item changed once in List. |
| My tasks and task detail · act on assignments | It was easy to lose the way back. | Keep assignment, due date and quick status changes. Return to the default list. H3, H7 | Open a due item on a phone, update it and return. |
| Calendar · plan by date | Empty days consume most of a phone screen. | Keep a desktop month. On phones give events and today space, including type and time. H2, H8 | Find a meeting and a deadline on the same date. Change months and return to today. |
| Meetings · find a session | Repeated next-meeting information displaced rows. | Show the schedule once, with Write or Open minutes at the meeting. H1, H6 | Find a past meeting and an upcoming one and inspect the different minutes actions. |
| Meeting detail · prepare and record | Setup fields competed with note taking. | Lead with minutes. Preserve details, agenda, notes, attendees and related work. Disclose edit controls on demand. H3, H8 | Open an agenda, dismiss editing and start minutes without losing context. |
| Minutes index and editor · turn decisions into work | Assignment mistakes were hard to see until after creation. | Keep draft, approval, optional recorder and writing tools. Review parsed actions, owners and dates before creating tasks. H5, H10, Confluence | Test an unassigned bullet, repeat review and confirm the linked owner after reload. |
| QA tickets · triage issues | Unaligned metadata made comparisons slow. | Use labeled columns, visible priority and status, and a narrow-screen layout. Keep project, date, person and status filters. H4, H6 | Filter to open tickets and compare the count with the dashboard. Clear a zero-result search. |
| Ticket detail · give someone reproducible evidence | Pictures could be far from the fix. Copy and export had different results. | Keep one Word-style editor. Offer Side by side for pictures on wider screens, stack on phones and surface Add image. Label text-only copy and preview HTML. H3, H6, Asana | Compare a marked picture and fix with the downloaded file. Verify comments before sharing. |
| Documents · organize files | Repeated navigation and narrow tabs competed with file actions. | Keep New, folders, uploads, list/grid and filters together with the other workspace views. H4, H7 | Open a folder from both layouts. Follow the old documents URL. |
| Document editor · write and distribute | Metadata can crowd the writing area. | Preserve editing, page insertion, version tools, import where available, printing and download in a shared editor. H3, H7 | Add a page, reopen the draft, inspect versions and preview a download. |
| Research library · track sources | A generic export label hid the format. | Keep source metadata and name the BibTeX export. H2, H6 | Find a saved reference and compare its title and author with the export. |
| Team · manage membership | Invitation and roster controls competed. | Group invitation fields and preserve member roles and pending status. H1, H5 | Check a pending invite against its intended role without sending a real email. |
| Reports · hand work over | Metrics and competing buttons obscured the deliverable. | Keep compact metrics, a primary handoff download and secondary printing. H1, H8 | Compare the handoff with the completed project and check excluded content. |
| Archive · retrieve completed work | A delayed task snapshot could show a stale completion percentage. | Use the current snapshot for completion feedback. Keep automatic archiving for nonempty completed projects. H1 | Compare an empty project with a one-task project before and after completion. |
| Settings · configure and recover | Rare actions distracted from daily preferences. | Group sharing, backups and sample data in disclosures. Keep notification deep links. H3, H5 | Follow a notification settings link, expand backup tools and cancel without changing data. |
| Alerts and Me · follow updates and reach account tools | Repeated navigation crowded small screens. | Retain alert targets and account shortcuts in the shared shell and phone navigation. H4, H7 | Follow an alert and open settings from Me with the bottom bar visible. |

**Scope.** The public page is an entry point. Sample projects are optional fixtures in the working app. The two color studies render live ticket rows. Account-dependent features remain gated. The Expo source was reviewed for overview, tasks, meetings, minutes, tickets, documents, references, creation forms and settings. Its overview uses the shared attention rules and its task view uses List terminology. Native ticket evidence still goes through its linked document. Native interaction and parity with the web editor remain unverified.

## What the dashboard means

The [shared selector](../packages/shared/src/attention.ts) reads the existing workspace. It excludes archived projects and completed tasks. The web queue shows up to two per group. Overdue means an unfinished task with a due date before local today. Due next starts today and excludes undated tasks. Meetings include scheduled sessions still in progress until they end and exclude cancellations. QA tickets have their own group, ordered by overdue first, then explicit urgent priority, then earliest due date within each group. Only a saved priority of **Urgent** earns that word. An overdue ticket counts in All overdue but appears only once in the queue. Secondary assignments exclude the displayed IDs. These are display rules and create no records.

## Verification log

Reviewed the local app before and after changes. For creation and completion tests I used a separate local production origin on port 4011 and its optional sample data. This kept test records out of the everyday workspace on port 4000. The test server is stopped. The workflow runs preceded final layout and selector cleanup. The final build and automated checks ran afterward.

| Scenario | Observed result | Failure or limit |
|---|---|---|
| First visit · what is due next? | The empty workspace offered sample projects. After loading them, Needs attention distinguished a Dec 16 overdue item from “Fix the login button on small phones” due Today, Dec 18. Enter opened the task with John Reyes and the correct date at both widths. | This was a scripted walkthrough. A first-time participant still needs to demonstrate unaided discovery. |
| Meeting to assigned task | Started Design critique minutes. Blank review gave instructions. On phone, the bullet “Test phone layout due 2026-12-23” produced Dec 23 and Unassigned. Selected Maria Santos and activated Create tasks with Enter. “1 task added” appeared. Desktop reload showed the linked task and owner. Repeat review had no changes. | First activation during loading did not transition. Retrying with Enter worked. Concurrent writers were untested. Matching uses normalized titles within a meeting. Check the existing task if two actions need the same title or a different owner. |
| List versus board | After creation, both views showed the same sorted set of 28 task labels, including two existing “Book the interview room” entries, 27 distinct titles. Switching preserved the count. | This was a comparison of visible titles and counts. The views share the same records in code. Equal titles alone do not establish duplicate IDs. |
| Share QA evidence | Checked HARB-9 “Login button does nothing on small phones” in desktop and phone previews. Downloaded HTML included inline base64 image data, “The Log in button is hidden behind the keyboard.” and “The screen should scroll so the button stays visible above the keyboard.” | First layout missed the editor’s image wrapper and the preview clipped on phones. Fixed and rechecked both. Local file reopening was blocked in the browser, so file contents were inspected directly. No external send, clipboard paste, new annotation or offline recipient test. Hosted images may need a connection. |
| Finish a project | Created Handoff check. It stayed active with zero tasks. Added Verify final report and selected Done. Automatic archive and the Work complete report showed 1/1. Download contained the task and the handoff excluded recordings. | Saw Archived briefly paired with 0% in the header. Changed it to use the current snapshot. The full creation sequence was not repeated after that fix. |

**Responsive review.** Checked 26 web views at 1440 and 390 CSS pixels after changes, including both task layouts, new and existing minutes, editor, report, archive, account and phone destinations. No page-level horizontal overflow was measured. At 320 pixels also checked dashboard, meetings, tickets, projects, task list, ticket detail, written minutes and documents. Corrected clipped sticky titles and document navigation. A wide board may scroll within its own region.

**Keyboard and recovery.** Enter opened the due item. Shift+Tab returned visible focus from search to the calendar. Escape dismissed Create and restored trigger focus. Checked export dismissal, zero search results with clear filters, missing ticket and task links, empty minutes guidance, the signed-out invitation gate and old document and minutes redirects. No real invitation or cloud login was attempted.

**Contrast.** Sampled rendered normal text on the desktop dashboard and two light QA previews. Lowest sampled ratios were 5.21 to 1, 5.55 to 1 and 5.30 to 1 respectively. Primary buttons in the previews measured 7.13 and 7.83 to 1. This sampling cannot establish WCAG 2.2 AA conformance. Screen readers, physical devices, text scaling, all control states, drag alternatives for every reorder, dark mode and custom accent combinations still need independent checks.

**Automated checks.** `npm run check` passed type checks, lint, 44 shared tests, 4 editor tests, 13 database checks, 21 notification checks and the production build. The [attention regression tests](../packages/shared/test/attention.test.ts) cover the shared selection logic. No backend, permission or stored-data migration was required for the redesign.
