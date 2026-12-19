import { needsRetest } from './work';
import { DUPLICATE_PROJECT_NAME, projectNameKey, projectNameTaken } from './domain';
import { announcementFields, canPublish, postState, visiblePost, type PostFields } from './announcements';
import { createLocalNotifications } from './localNotifications';
import { deviceZone, isLate } from './notifications';
import { safeFileName, uuid, type CohivraStore } from './store';
import type { Announcement, AnnouncementEvent, DocumentFolder, Page, Project, Snapshot, TableName, Task, TaskStatus } from './types';

export interface KeyValue { getItem(key: string): string | null | Promise<string | null>; setItem(key: string, value: string): void | Promise<void>; removeItem(key: string): unknown }
/** Where uploaded files and recordings live on this device. */
export interface LocalFiles {
  save(path: string, data: Blob | ArrayBuffer, localUri?: string): Promise<void>;
  url(path: string): Promise<string | null>;
  delete(path: string): Promise<void>;
}
export interface LocalOptions {
  storage: KeyValue;
  files: LocalFiles;
  initial?: () => Snapshot;
  /** Serialises writes across browser tabs. */
  lock?: <T>(work: () => Promise<T>) => Promise<T>;
  /** Tells other tabs that something changed, and listens for them. */
  channel?: { announce(): void; listen(onChange: () => void): () => void };
}

export const LOCAL_KEY = 'cohivra.local.v1';
export const bodyKey = (id: string) => `cohivra.body.${id}`;

export function emptyWorkspace(now = new Date()): Snapshot {
  const created_at = now.toISOString();
  return {
    workspace: { id: 'local', name: 'My workspace', created_at },
    userId: 'me',
    announcements: [],
    announcement_events: [],
    members: [{ id: 'm-me', workspace_id: 'local', user_id: 'me', role: 'owner', full_name: 'Me', email: '' }],
    projects: [], sprints: [], tasks: [], comments: [], meetings: [], recordings: [], documents: [], library_references: [], pages: [], document_folders: [],
  };
}

/** The personal store: no account, everything is kept on this device. */
export function createLocalStore({ storage, files, initial = emptyWorkspace, lock = (work) => work(), channel }: LocalOptions): CohivraStore {
  let queue: Promise<unknown> = Promise.resolve();

  async function read(): Promise<Snapshot> {
    const saved = await storage.getItem(LOCAL_KEY);
    if (!saved) return initial();
    // Unreadable data is reported rather than replaced, so nothing is lost by accident.
    let parsed: Snapshot;
    try { parsed = JSON.parse(saved) as Snapshot; } catch { throw new Error('Your saved data could not be read. Restore a backup before making changes.'); }
    // Data saved before documents existed has no list for them.
    parsed.pages ??= [];
    parsed.announcements ??= [];
    parsed.announcement_events ??= [];
    if (!Array.isArray(parsed.document_folders)) parsed.document_folders = [];
    return parsed;
  }
  function change<T>(work: (s: Snapshot) => T | Promise<T>): Promise<T> {
    const run = queue.then(() => lock(async () => {
      const s = await read();
      const result = await work(s);
      await storage.setItem(LOCAL_KEY, JSON.stringify(s));
      channel?.announce();
      return result;
    }));
    queue = run.catch(() => {});
    return run;
  }
  const rows = (s: Snapshot, table: TableName) => s[table] as unknown as Record<string, unknown>[];

  /** Track completion separately from the first hand-in for review. */
  function trackTaskStatus(s: Snapshot, row: Record<string, unknown>, before: TaskStatus) {
    const after = row.status as TaskStatus;
    if (after === before) return;
    const at = Date.now();
    row.completed_at = after === 'done' ? new Date(at).toISOString() : null;
    const handedIn = (x: TaskStatus) => x === 'in_review' || x === 'done';
    if (handedIn(after) && !handedIn(before)) {
      row.submitted_at = new Date(at).toISOString();
      row.submitted_late = isLate((row.due_date as string | null) ?? null, at, s.workspace.time_zone ?? deviceZone());
    } else if (!handedIn(after)) {
      row.submitted_at = null;
      row.submitted_late = null;
    }
  }

  function allocateTicket(s: Snapshot, projectId: unknown) {
    const project = s.projects.find((p) => p.id === projectId);
    if (!project) throw new Error('That project no longer exists.');
    const siblings = s.tasks.filter((ticket) => ticket.project_id === project.id);
    const number = Math.max(project.next_task_number ?? 1, Math.max(0, ...siblings.map((ticket) => ticket.number)) + 1);
    project.next_task_number = number + 1;
    return { number, position: Math.max(0, ...siblings.map((ticket) => ticket.position)) + 1 };
  }

  function requireFolder(s: Snapshot, id: unknown) {
    if (id != null && !s.document_folders.some((folder) => folder.id === id)) throw new Error('That folder no longer exists.');
  }

  function validateFolderName(s: Snapshot, folder: DocumentFolder) {
    const name = folder.name?.trim();
    if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\')) throw new Error('Enter a valid folder name.');
    if (s.document_folders.some((other) => other.id !== folder.id && other.parent_id === folder.parent_id && other.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new Error('A folder with that name already exists here.');
    }
  }

  const notifications = createLocalNotifications({ storage, read: () => queue.then(read), lock, channel });

  return {
    mode: 'local',
    notifications,
    load: () => queue.then(read),
    insert: (table, row) => change((s) => {
      if (table === 'announcements' && !canPublish(s)) throw new Error('Only owners and admins can publish announcements.');
      const fields = table === 'announcements' ? postFields(row as Partial<PostFields>) : row;
      if (table === 'announcement_events') {
        const e = row as Partial<AnnouncementEvent>;
        const p = s.announcements.find(p => p.id === e.announcement_id);
        if (!p || !visiblePost(p, s.userId) || e.revision !== (p.revision ?? 1) ||
          !e.kind || !['comment','read','ack','dismiss','remind','like','unlike'].includes(e.kind) ||
          (postState(p) !== 'Feed' && !(postState(p) === 'Archived' && e.kind === 'read')) ||
          (e.kind === 'comment' && (p.options?.comments === false || !e.body?.trim() || e.body.length > 2000)) ||
          (e.kind === 'remind' && !canPublish(s)) || (['ack','remind'].includes(e.kind) && !p.options?.ack)) {
          throw new Error('This announcement cannot accept that response.');
        }
        const event = { id: uuid(), workspace_id: s.workspace.id, actor_id: s.userId, created_at: new Date().toISOString(),
          kind: e.kind, revision: e.revision, announcement_id: p.id, body: e.body ?? '' };
        s.announcement_events.push(event);
        return event as never;
      }
      const full: Record<string, unknown> = { id: uuid(), workspace_id: s.workspace.id, created_at: new Date().toISOString(), ...defaults(table, s), ...fields };
      if (table === 'projects' && typeof full.name === 'string' && projectNameTaken(s.projects, full.name)) {
        throw new Error(DUPLICATE_PROJECT_NAME);
      }
      if (table === 'tasks') {
        const { number, position } = allocateTicket(s, full.project_id);
        full.number = number;
        if (full.status === 'done') full.blocked_reason = null;
        full.retested_at = full.retested_by = null;
        full.completed_at = full.status === 'done' ? new Date().toISOString() : null;
        full.position = (row as Partial<Task>).position ?? position;
      }
      if (table === 'document_folders') {
        requireFolder(s, full.parent_id);
        validateFolderName(s, full as unknown as DocumentFolder);
      }
      if (table === 'pages' || table === 'documents') requireFolder(s, full.folder_id);
      if ((table === 'pages' || table === 'documents') && full.task_id) {
        const task = s.tasks.find((ticket) => ticket.id === full.task_id);
        if (!task) throw new Error('That ticket no longer exists.');
        full.project_id = task.project_id;
      }
      rows(s, table).push(full);
      return full as never;
    }),
    update: (table, id, patch) => change((s) => {
      const row = rows(s, table).find((r) => r.id === id);
      if (!row) throw new Error('That item no longer exists.');
      if (table === 'announcements') {
        if (!canPublish(s) || row.author_id !== s.userId) throw new Error('You cannot edit this announcement.');
        const old = row as unknown as Announcement;
        const next = postFields({ ...old, ...patch } as Announcement);
        s.announcement_events.push({ id: uuid(), announcement_id: id, workspace_id: s.workspace.id, actor_id: s.userId,
          kind: 'history', revision: old.revision ?? 1, created_at: new Date().toISOString(), body: '', previous: { ...old } });
        const content = (p: PostFields) => JSON.stringify([p.title, p.body, p.publish_at, p.expires_at, { ...p.options, pinned: undefined, archived: undefined }]);
        Object.assign(row, next, { revision: (old.revision ?? 1) + Number(content(old) !== content(next)) });
        return;
      }
      if (table === 'announcement_events') throw new Error('Responses cannot be edited.');
      if (table === 'document_folders') {
        const changes = patch as Partial<DocumentFolder>;
        if (Object.keys(changes).some((key) => key !== 'name')) throw new Error('Only the folder name can be changed.');
        validateFolderName(s, { ...row, ...changes } as unknown as DocumentFolder);
      }
      if (table === 'pages' || table === 'documents') requireFolder(s, (patch as Partial<Page>).folder_id);
      if (table === 'projects') {
        const name = (patch as Partial<Project>).name;
        const previous = typeof row.name === 'string' ? projectNameKey(row.name) : null;
        if (typeof name === 'string' && projectNameKey(name) !== previous && projectNameTaken(s.projects, name)) {
          throw new Error(DUPLICATE_PROJECT_NAME);
        }
      }
      if (table === 'tasks') {
        const task = row as unknown as Task;
        const edit = patch as Partial<Task>;
        const closing = edit.status === 'done' && task.status !== 'done';
        if (needsRetest(task, edit) && !edit.retested_at) throw new Error('Confirm a successful retest before closing this ticket.');
        const done = (edit.status ?? task.status) === 'done';
        const verified = closing && edit.retested_at && (edit.type ?? task.type) === 'bug';
        patch = { ...patch,
          blocked_reason: done ? null : (edit.blocked_reason === undefined ? task.blocked_reason : edit.blocked_reason?.trim() || null),
          retested_at: verified ? new Date().toISOString() : done ? task.retested_at : null,
          retested_by: verified ? s.userId : done ? task.retested_by : null,
        };
        // Completion time is derived from status, never from a form field.
        if ('completed_at' in patch) patch = { ...patch, completed_at: row.completed_at };
        const projectId = (patch as Partial<Task>).project_id;
        if (projectId !== undefined && projectId !== row.project_id) {
          const order = allocateTicket(s, projectId);
          const before = row.status as TaskStatus;
          Object.assign(row, patch, order, { sprint_id: null });
          trackTaskStatus(s, row, before);
          for (const item of [...s.pages, ...s.documents]) {
            if (item.task_id === id) item.project_id = projectId;
          }
          return;
        }
      }
      const before = row.status as TaskStatus;
      Object.assign(row, patch);
      if (table === 'tasks') trackTaskStatus(s, row, before);
    }),
    async remove(table, id) {
      const orphaned = await change((s) => {
        if (table === 'announcements' && !canPublish(s)) throw new Error('Only owners and admins can remove announcements.');
        if (table === 'announcements') s.announcement_events = s.announcement_events.filter(e => e.announcement_id !== id);
        if (table === 'announcement_events') throw new Error('Responses cannot be removed.');
        const gone: string[] = [];
        const bodies: string[] = [];
        const dropPages = (match: (p: Page) => boolean) => {
          for (const page of s.pages.filter(match)) bodies.push(page.id, ...page.versions.map((v) => v.id));
          s.pages = s.pages.filter((p) => !match(p));
        };
        if (table === 'pages') dropPages((p) => p.id === id);
        if (table === 'document_folders') {
          if (s.document_folders.some((folder) => folder.parent_id === id)) throw new Error('This folder still contains subfolders.');
          for (const entry of [...s.pages, ...s.documents]) {
            if (entry.folder_id === id) entry.folder_id = null;
          }
        }
        if (table === 'recordings' || table === 'documents') gone.push(...s[table].filter((r) => r.id === id).map((r) => r.path));
        if (table === 'projects') {
          const tasks = new Set(s.tasks.filter((t) => t.project_id === id).map((t) => t.id));
          s.tasks = s.tasks.filter((t) => !tasks.has(t.id));
          dropPages((p) => !!p.task_id && tasks.has(p.task_id));
          s.documents.forEach((d) => { if (d.task_id && tasks.has(d.task_id)) d.task_id = null; });
          s.pages.forEach((p) => { if (p.project_id === id) p.project_id = null; });
          s.comments = s.comments.filter((c) => !tasks.has(c.task_id));
          s.sprints = s.sprints.filter((x) => x.project_id !== id);
          for (const list of [s.meetings, s.documents, s.library_references]) list.forEach((x) => { if (x.project_id === id) x.project_id = null; });
        }
        if (table === 'tasks') {
          s.comments = s.comments.filter((c) => c.task_id !== id);
          dropPages((p) => p.task_id === id);
          s.documents.forEach((d) => { if (d.task_id === id) d.task_id = null; });
        }
        if (table === 'meetings') {
          gone.push(...s.recordings.filter((r) => r.meeting_id === id).map((r) => r.path));
          s.recordings = s.recordings.filter((r) => r.meeting_id !== id);
          s.tasks.forEach((t) => { if (t.meeting_id === id) t.meeting_id = null; });
          dropPages((p) => p.meeting_id === id);
          s.documents.forEach((d) => { if (d.meeting_id === id) d.meeting_id = null; });
        }
        (s as unknown as Record<string, unknown>)[table] = rows(s, table).filter((r) => r.id !== id);
        return { gone, bodies };
      });
      for (const path of orphaned.gone) await files.delete(path);
      for (const body of orphaned.bodies) await storage.removeItem(bodyKey(body));
    },
    async upload(_bucket, filename, data, _mime, localUri) {
      const path = `local/${uuid()}-${safeFileName(filename)}`;
      await files.save(path, data, localUri);
      return path;
    },
    fileUrl: (_bucket, path) => files.url(path),
    readBody: async (id) => (await storage.getItem(bodyKey(id))) ?? null,
    writeBody: async (id, body) => { await storage.setItem(bodyKey(id), body); channel?.announce(); },
    removeBody: async (id) => { await storage.removeItem(bodyKey(id)); },
    addMember: (email, role, name) => change((s) => {
      s.members.push({ id: uuid(), workspace_id: s.workspace.id, user_id: uuid(), role, full_name: name.trim() || email, email });
    }),
    subscribe: (onChange) => channel?.listen(onChange) ?? (() => {}),
  };
}

function postFields(p: Partial<PostFields>) {
  return { ...announcementFields(p), options: p.options ?? {}, publish_at: p.publish_at ?? new Date().toISOString(), expires_at: p.expires_at ?? null };
}

/** Mirrors the column defaults in the database schema. */
function defaults(table: TableName, s: Snapshot): Record<string, unknown> {
  const map: Record<TableName, Record<string, unknown>> = {
    projects: { description: '', status: null, due_date: null },
    sprints: { goal: '', starts_on: null, ends_on: null, state: 'planned' },
    tasks: { sprint_id: null, meeting_id: null, description: '', type: 'task', status: 'todo', priority: 'medium', assignee_id: null, due_date: null, points: null },
    comments: { author_id: s.userId },
    announcements: { author_id: s.userId, revision: 1 },
    announcement_events: { actor_id: s.userId },
    meetings: { project_id: null, duration_minutes: 30, location: '', agenda: '', minutes: '', decisions: '', status: 'scheduled', attendee_ids: [] },
    recordings: { duration_seconds: 0, size_bytes: 0, created_by: s.userId },
    documents: { project_id: null, version: 1, size_bytes: 0, uploaded_by: s.userId },
    library_references: { project_id: null, type: 'article', authors: [], year: null, venue: '', volume: '', issue: '', pages: '', doi: '', url: '', abstract: '', tags: [], notes: '', is_read: false, added_by: s.userId },
    pages: { project_id: null, meeting_id: null, task_id: null, kind: 'doc', title: 'Untitled', excerpt: '', words: 0, versions: [], updated_at: new Date().toISOString(), created_by: s.userId },
    document_folders: { parent_id: null },
  };
  return map[table];
}
