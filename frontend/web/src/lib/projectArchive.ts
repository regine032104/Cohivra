import type { Project, Snapshot } from "@cohivra/shared";

// Completion is a progress measurement. Only an explicit owner action hides a project.
export function archivedProjects(data: Pick<Snapshot, "projects">) {
  return new Set(data.projects.filter(p => p.archived_at).map(p => p.id));
}

export function canArchive(data: Pick<Snapshot, "members" | "userId">) {
  return data.members.some(m => m.user_id === data.userId && m.role === "owner");
}

export function activeProjects(data: Pick<Snapshot, "projects">, selected?: string): Project[] {
  return data.projects.filter(p => !p.archived_at || p.id === selected);
}
