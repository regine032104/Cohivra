# Design system

See the [Cohivra usability review](UI-AUDIT.md) for the page-by-page decisions, accessibility checks, palette previews and workflow test results.

The web and native apps use [shared tokens](../packages/shared/src/tokens.ts) for color, type size, and radius. The web generates CSS variables and mobile reads the same values directly. Use [studio.css](../frontend/web/src/app/studio.css) and [mobile controls](../apps/mobile/src/components/ui.tsx) for shared components.

## Look

- **Headers** use charcoal (#1C1E1D) with white titles. Leave room for the primary action. Confine the orange and green artwork to the header corner. Keep editor controls clear of decoration.
- **Typography** uses Instrument Sans with a 15 px body and 13 px secondary labels. Allow labels to wrap on narrow screens. Preserve fonts chosen by document authors.
- **Color** uses Emerald (#006342) for the default primary action and active navigation. Use soft fills with text labels for status and priority. Reserve red for errors, overdue work and destructive actions.
- **Surfaces** group related rows on white over a warm gray canvas (#F3F4F2). Dark mode uses charcoal surfaces. Respect device mode and saved accent overrides.
- **Navigation** groups desktop destinations under Work, Workspace and Manage. Phone browsers use Home, Tasks, Meetings, Alerts and More. The native tabs are Home, Projects and Meetings. QA tickets sit beside tasks in Projects.
- **Icons** use the same mark on the welcome screen, in navigation and on the app icon. Use platform icons for native controls.
- **Writing:** one editor everywhere (`packages/editor`). Documents are white pages on the app canvas; saving is
  automatic and earlier versions are kept.
- **Controls:** segmented controls for a few exclusive choices, filter pills or dropdowns for longer lists, sheets for
  focused tasks.
- **Words:** plain ones. Projects hold tasks. Waiting work is "Later". Meetings are Planned, Done or Cancelled.

## Projects and filters

- **Groups:** tasks are listed in collapsible, color-edged groups: Active, Later and Done. Meetings group as Upcoming,
  Past and Cancelled.
- **Cells:** status, priority and minutes state are solid colored blocks that always carry a text label. Where a value
  can change, the block is the control. Colors live in `statusColors`, `priorityColors`, `momColors` and
  `groupColors` in the shared tokens.
- **Filters:** every list can be searched and narrowed, with one control to clear all filters. Use the same record when switching between table and board views.

## Meetings and minutes

Open minutes directly from the meeting list. Drafts start with the agenda, notes, decisions and linked tasks.
Each action item includes its owner and due date where available. Approval locks the document.
The meeting itself keeps its details, agenda and notes. “I attended” shows past meetings that name you.

## Motion

Motion shows what changed and where you went. It does not decorate.

| Moment | Web | Mobile |
| --- | --- | --- |
| Work moves (including a teammate's change) | Cards and rows glide to their new place | List rows slide and fade |
| Changing tabs | Short crossfade with a slight lift | Native |
| Opening a meeting | Push and pop; the title travels from list to page | Native push and pop |
| Sheets | Rise and dismiss; drag the header down on phones | Native modal |
| Selection | The highlight slides between choices | Wrapping segments and native tabs |
| Press | Slight scale down | Spring scale on buttons, with haptics |

Web movement uses a decelerating curve. A slight overshoot is reserved for small moving parts such as the selection
highlight and switch thumbs. With Reduce Motion on, the web drops the movement; mobile relies on the system setting,
which native transitions and Reanimated follow.

## Accessibility

Visible focus rings, labelled controls, 44 pt primary touch targets, a keyboard alternative to drag and drop, and
solid bars when the device asks for reduced transparency on the web.

The running apps are the interactive prototype. No Penpot or Figma file has been created.
