import { projectDocuments, projectFolderTree, TEMPLATES, type PageKind, type Snapshot } from '@cohivra/shared';

const standalone = new Set<PageKind>(['doc', 'note', 'proposal', 'report', 'project']);
export const documentTemplates = TEMPLATES.filter(t => standalone.has(t.kind));

export function personalDocuments(data: Snapshot, project: string, remembered: string[]) {
  const items = projectDocuments(data, project);
  const pages = items.pages.filter(p => p.created_by === data.userId && !p.task_id && !p.meeting_id && standalone.has(p.kind));
  const documents = items.documents.filter(d => d.uploaded_by === data.userId);
  const entries = [...pages, ...documents];
  const { folders } = projectFolderTree(data, project, entries);
  // Shared folders have no creator. Keep paths to personal files and locally created empty folders.
  const parents = new Map(folders.map(f => [f.id, f.parent_id]));
  const visible = new Set<string>();
  function include(id?: string | null) {
    while (id && !visible.has(id)) {
      visible.add(id);
      id = parents.get(id);
    }
  }
  entries.forEach(item => include(item.folder_id));
  remembered.forEach(include);
  return { pages, documents, tree: folders.filter(f => visible.has(f.id)) };
}
