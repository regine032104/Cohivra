import { archivedProjects } from './domain';
import type { CohivraStore } from './store';
import type { DocumentFile, DocumentFolder, Page, Snapshot } from './types';

export const DOCUMENT_GROUPS = [
  { id: 'project', label: 'Project docs' },
  { id: 'task', label: 'Task docs' },
  { id: 'meeting', label: 'Meeting docs' },
] as const;

export function documentGroup(page: Pick<Page, 'kind' | 'meeting_id' | 'task_id'>) {
  if (page.meeting_id || page.kind === 'agenda' || page.kind === 'meeting_notes' || page.kind === 'mom') return 'meeting';
  if (page.task_id || page.kind === 'task') return 'task';
  return 'project';
}

export function documentProjects(data: Snapshot) {
  const archived = archivedProjects(data);
  const projects = [...data.projects].sort((a, b) =>
    Number(archived.has(a.id)) - Number(archived.has(b.id)) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { archived, projects };
}

/** Follow the linked work if it has changed projects since the document was created. */
export function projectDocuments(data: Snapshot, project: string) {
  const meetings = new Map(data.meetings.map(m => [m.id, m.project_id]));
  const tasks = new Map(data.tasks.map(t => [t.id, t.project_id]));
  const belongs = (item: Page | DocumentFile) => {
    if (item.meeting_id && meetings.has(item.meeting_id)) return meetings.get(item.meeting_id) === project;
    if (item.task_id && tasks.has(item.task_id)) return tasks.get(item.task_id) === project;
    return item.project_id === project;
  };
  return { pages: data.pages.filter(belongs), documents: data.documents.filter(belongs) };
}

// Folders predate project scoping. A private parent in the existing tree keeps
// new folders (even empty ones) separate without moving old files or folders.
const prefix = '.cohivra-project-';
export const reservedFolderName = (name: string) => name.trim().toLowerCase().startsWith(prefix);
const scopeName = (project: string) => prefix + project;

export function projectFolderTree(data: Snapshot, project: string, entries: (Page | DocumentFile)[]) {
  const scopes = new Set(data.projects.map(p => scopeName(p.id)));
  const byId = new Map(data.document_folders.map(f => [f.id, f]));
  const children = new Map<string | null, DocumentFolder[]>();
  const parents = new Map<string | null, string>();
  const visible = new Set<string>();
  function includeAncestors(id?: string | null) {
    while (id && !visible.has(id)) {
      visible.add(id);
      id = byId.get(id)?.parent_id;
    }
  }
  for (const entry of entries) includeAncestors(entry.folder_id);
  for (const folder of data.document_folders) {
    const siblings = children.get(folder.parent_id) ?? [];
    siblings.push(folder);
    children.set(folder.parent_id, siblings);
    if (folder.name === scopeName(project)) {
      parents.set(folder.parent_id, folder.id);
      includeAncestors(folder.id);
    }
  }

  // Within a scoped branch all subfolders belong to the same project.
  for (const root of [...parents.values()]) {
    const stack = [root];
    while (stack.length) {
      const id = stack.pop()!;
      if (parents.has(id)) continue;
      parents.set(id, id);
      visible.add(id);
      for (const child of children.get(id) ?? []) stack.push(child.id);
    }
  }
  const folders = data.document_folders.filter(f => visible.has(f.id) && !scopes.has(f.name))
    .map(f => {
      const parent = f.parent_id && byId.get(f.parent_id);
      return parent && scopes.has(parent.name) ? { ...f, parent_id: parent.parent_id } : f;
    });
  return { folders, parents };
}

/** Only create a backing folder on the first subfolder write, never while browsing. */
export async function folderDestination(store: CohivraStore, data: Snapshot, project: string, parent: string | null) {
  const { pages, documents } = projectDocuments(data, project);
  const tree = projectFolderTree(data, project, [...pages, ...documents]);
  if (parent && !tree.folders.some(f => f.id === parent)) throw new Error('This folder is no longer available in this project.');
  const existing = tree.parents.get(parent);
  if (existing) return existing;
  const root = await store.insert('document_folders', { name: scopeName(project), parent_id: parent });
  return root.id;
}
