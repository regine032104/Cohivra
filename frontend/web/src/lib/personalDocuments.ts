import { projectDocuments, projectFolderTree, TEMPLATES, type CohivraStore, type PageKind, type Snapshot } from "@cohivra/shared";
import { readSampleManifest } from "./sampleManifest";

const standalone = new Set<PageKind>(["doc", "note", "proposal", "report", "project"]);
export const documentTemplates = TEMPLATES.filter(t => standalone.has(t.kind));

// Shared folders have no creator field. Remember new ones for this browser
// so they stay visible even when empty. This only affects the Documents view.
const folderKey = (data: Snapshot, id: string) => `cohivra:folder:${data.workspace.id}:${data.userId}:${id}`;
const sessionFolders = new Set<string>();

export function rememberFolder(data: Snapshot, id: string) {
  const key = folderKey(data, id);
  sessionFolders.add(key);
  try { localStorage.setItem(key, "1"); } catch { /* Session only when storage is unavailable. */ }
}

function rememberedFolder(data: Snapshot, id: string) {
  const key = folderKey(data, id);
  if (sessionFolders.has(key)) return true;
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}

export function personalDocumentItems(data: Snapshot, mode: CohivraStore["mode"]) {
  const samples = mode === "local" ? readSampleManifest() : null;
  const samplePages = new Set(Array.isArray(samples?.pages) ? samples.pages : []);
  const sampleFiles = new Set(Array.isArray(samples?.documents) ? samples.documents : []);
  const pages = data.pages.filter(page =>
    page.created_by === data.userId && !samplePages.has(page.id) &&
    !page.meeting_id && !page.task_id && standalone.has(page.kind)
  );
  const documents = data.documents.filter(file =>
    file.uploaded_by === data.userId && !sampleFiles.has(file.id)
  );

  return { pages, documents };
}

export function personalDocuments(data: Snapshot, project: string, mode: CohivraStore["mode"]) {
  const { pages, documents } = projectDocuments({ ...data, ...personalDocumentItems(data, mode) }, project);
  const entries = [...pages, ...documents];
  const { folders } = projectFolderTree(data, project, entries);
  if (mode === "local") return { pages, documents, tree: folders };

  // Keep paths to personal items even when someone else made the parent.
  const parents = new Map(folders.map(f => [f.id, f.parent_id]));
  const visible = new Set<string>();
  function includePath(id?: string | null) {
    while (id && !visible.has(id)) {
      visible.add(id);
      id = parents.get(id);
    }
  }
  for (const item of entries) includePath(item.folder_id);
  for (const folder of folders) {
    if (rememberedFolder(data, folder.id)) includePath(folder.id);
  }
  return { pages, documents, tree: folders.filter(f => visible.has(f.id)) };
}
