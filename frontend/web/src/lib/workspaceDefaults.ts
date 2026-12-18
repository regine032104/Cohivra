import { PRIORITIES, type Priority, type Workspace } from "@cohivra/shared";

type WebWorkspace = Workspace & { web_settings?: Record<string, unknown> };

export function preferenceKey(workspace: Workspace) {
  return "cohivra.workspace.defaults." + workspace.id;
}

export function workspaceDefaults(workspace: WebWorkspace) {
  let saved = workspace.web_settings;
  if (!saved && workspace.id === "local" && typeof window !== "undefined") {
    try { saved = JSON.parse(localStorage.getItem(preferenceKey(workspace)) || "{}"); } catch { /* Use built-in defaults. */ }
  }
  const text = (key: string) => typeof saved?.[key] === "string" ? saved[key].slice(0, 500) : "";
  const priority = (key: string): Priority => PRIORITIES.find(p => p === saved?.[key]) ?? "medium";
  const duration = Number(saved?.duration);
  return {
    description: text("description"),
    projectTemplate: text("projectTemplate"),
    taskTemplate: text("taskTemplate"),
    taskPriority: priority("taskPriority"),
    taskStatus: saved?.taskStatus === "backlog" ? "backlog" as const : "todo" as const,
    ticketPriority: priority("ticketPriority"),
    ticketTemplate: text("ticketTemplate"),
    duration: Number.isInteger(duration) && duration > 0 && duration <= 1440 ? duration : 30,
    agenda: text("agenda"),
    layout: saved?.layout === "list" ? "list" as const : "grid" as const,
  };
}

export const dateKey = (userId: string) => "cohivra.dates." + userId;
export function displayDeadline(day: string, userId: string) {
  const preference = typeof window === "undefined" ? null : localStorage.getItem(dateKey(userId));
  if (preference === "iso") return day;
  const locale = preference === "day" ? "en-GB" : preference === "month" ? "en-US" : undefined;
  return new Date(day + "T12:00").toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
}
