export const NAV = [
  ["Work", [
    ["/", "Dashboard", "home"],
    ["/projects", "Projects", "folder"],
    ["/tickets", "QA tickets", "tickets"],
    ["/announcements", "Team Hub", "announcement"],
  ]],
  ["Collaboration", [
    ["/meetings?view=documents", "Documents", "documents"],
  ]],
  ["More", [
    ["/projects?project=all", "Tasks", "tasks"],
    ["/timeline", "Timeline", "timeline"],
    ["/calendar", "Calendar", "calendar"],
    ["/reports", "Reports", "chart"],
    ["/projects?archive=1", "Archive", "archive"],
    ["/team", "Team", "team"],
  ]],
] as const;

// Account settings and meeting minutes also have direct shortcuts in search.
export const DESTINATIONS = [
  ...NAV.flatMap(([, links]) => [...links]),
  ["/settings", "Settings", "settings"],
  ["/announcements", "Announcements", "announcement"],
  ["/meetings", "Meetings", "meetings"],
  ["/meetings?view=minutes", "Meeting minutes", "list"],
] as const;
