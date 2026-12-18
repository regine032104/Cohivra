export const NAV = [
  ["Work", [
    ["/", "Dashboard", "home"],
    ["/projects", "Projects", "folder"],
    ["/projects?project=all", "Tasks", "projects"],
    ["/timeline", "Timeline", "timeline"],
    ["/tickets", "QA tickets", "tickets"],
  ]],
  ["Collaboration", [
    ["/meetings", "Meetings", "meetings"],
    ["/meetings?view=documents", "Documents", "documents"],
  ]],
  ["More", [
    ["/calendar", "Calendar", "calendar"],
    ["/reports", "Reports", "chart"],
    ["/projects?archive=1", "Archive", "archive"],
    ["/team", "Team", "team"],
    ["/settings", "Settings", "settings"],
  ]],
] as const;

// Minutes are a view inside Meetings. Keep the direct shortcut in search.
export const DESTINATIONS = [
  ...NAV.flatMap(([, links]) => [...links]),
  ["/meetings?view=minutes", "Meeting minutes", "list"],
] as const;
