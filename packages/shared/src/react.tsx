import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { needsRetest } from './work';
import type { Task } from './types';
import type { CohivraStore, Draft } from './store';
import type { Role, Snapshot, TableName, Tables } from './types';
import { canPublish, announcementFields, meetingPost, type BoardData, type BoardActions } from './announcements';

interface Actions {
  insert<K extends TableName>(table: K, row: Draft<K>): Promise<Tables[K] | null>;
  update<K extends TableName>(table: K, id: string, patch: Draft<K>): Promise<boolean>;
  remove(table: TableName, id: string): Promise<boolean>;
  addMember(email: string, role: Role, name: string): Promise<boolean>;
  refresh(): Promise<void>;
  fail(error: unknown): void;
  dismissError(): void;
}
export type WorkspaceState = Actions & { store: CohivraStore; data: Snapshot; qualityEnabled: boolean; sync: 'saving' | 'refreshing' | 'stale' | 'local' | 'cloud'; error: string | null; canEdit: boolean };

const Context = createContext<WorkspaceState | null>(null);

export function useWorkspace(): WorkspaceState {
  const value = useContext(Context);
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return value;
}

export function useScheduleMeeting() {
  const { data, insert, fail } = useWorkspace();
  const [announce, setAnnounce] = useState(false);
  const allowed = canPublish(data) && !data.feedUnavailable && !!data.announcement_events;
  async function scheduleMeeting(row: Draft<'meetings'>) {
    const meeting = await insert('meetings', row);
    if (meeting && allowed && announce && !await insert('announcements', meetingPost(meeting))) {
      fail(new Error('Meeting saved. The announcement failed. Create a meeting announcement in Team Hub and select the existing meeting.'));
    }
    return meeting;
  }
  return { allowed, announce, setAnnounce, scheduleMeeting };
}

/** Keep the native DOM bridge small and send only the data used by the feed. */
export function useAnnouncements() {
  const { data, store, canEdit, refresh } = useWorkspace();
  const board = useMemo<BoardData>(() => ({
    userId: data.userId, name: data.workspace.name, local: store.mode === 'local', manager: canPublish(data), canEdit,
    announcementsUnavailable: data.announcementsUnavailable,
    feedUnavailable: data.feedUnavailable || !data.announcement_events,
    announcements: data.announcements, announcement_events: data.announcement_events ?? [],
    meetings: data.meetings.map(({ id, title, location, starts_at, duration_minutes, status, video_link, project_id }) => ({
      id, title, location, starts_at, duration_minutes, status, video_link, project_id,
      minutesId: data.pages.find(p => p.kind === 'mom' && p.meeting_id === id)?.id,
    })),
    members: data.members.map(m => ({ id: m.user_id, name: m.full_name, position: m.position })),
    projects: data.projects.filter(p => !p.archived_at).map(p => ({
      id: p.id, name: p.name, people: data.members.filter(m =>
        data.tasks.some(t => t.project_id === p.id && t.assignee_id === m.user_id) ||
        data.meetings.some(x => x.project_id === p.id && x.attendee_ids?.includes(m.user_id))
      ).map(m => m.user_id),
    })),
  }), [data, store, canEdit]);
  const actions: Pick<BoardActions,'save'|'erase'|'respond'|'makeTask'> = {
    async save(fields, id) {
      const post = { ...fields, ...announcementFields(fields) };
      if (id) await store.update('announcements', id, post);
      else await store.insert('announcements', post);
      await refresh();
    },
    async erase(id) {
      await store.remove('announcements', id);
      await refresh();
    },
    async respond(announcement_id, kind, revision, body = '') {
      await store.insert('announcement_events', { announcement_id, kind, revision, body });
      await refresh();
    },
    async makeTask(title, project_id, assignee_id, due, priority) {
      await store.insert('tasks', { title, project_id, assignee_id, due_date: due || null,
        priority: priority === 'Urgent' ? 'urgent' : priority === 'Important' ? 'high' : 'medium', status: 'todo', type: 'task' });
      await refresh();
    },
  };
  return { board, ...actions };
}

export function WorkspaceProvider({ store, fallback, children, confirmRetest }: { confirmRetest: (title: string) => Promise<boolean>; store: CohivraStore; fallback: (error: string | null, retry: () => void) => ReactNode; children: ReactNode }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const snapshot = useRef<Snapshot | null>(null);
  const [saving, setSaving] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);
  const sync = saving ? 'saving' : stale ? 'stale' : refreshing ? 'refreshing' : store.mode;

  const fail = useCallback((e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong.'), []);
  const refresh = useCallback(async () => {
    const request = ++latest.current;
    setRefreshing(true);
    try {
      const next = await store.load();
      if (request === latest.current) {
        snapshot.current = next;
        setData(next);
        setStale(false);
      }
    } catch (e) {
      if (request === latest.current) {
        if (!snapshot.current) fail(e);
        else setStale(true);
      }
    } finally {
      if (request === latest.current) setRefreshing(false);
    }
  }, [store, fail]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const first = setTimeout(() => void refresh(), 0);
    const unsubscribe = store.subscribe(() => { clearTimeout(timer); timer = setTimeout(() => void refresh(), 250); });
    return () => { clearTimeout(first); clearTimeout(timer); unsubscribe(); };
  }, [store, refresh]);

  // RLS can release scheduled posts or hide a changed audience without a row event for this reader.
  useEffect(() => {
    if (!data || data.feedUnavailable || data.announcementsUnavailable || !data.announcement_events) return;
    let active = true;
    const check = async () => {
      const versions = await store.announcementVersions?.().catch(() => undefined);
      if (!active || !versions) return;
      const known = new Set(data.announcements.map(p=>p.id+':'+p.revision));
      if (known.size !== versions.length || versions.some(v=>!known.has(v))) void refresh();
    };
    const interval = store.announcementVersions ? setInterval(check, 60000) : undefined;
    const now = Date.now();
    const next = data.announcements.flatMap(p=>[p.publish_at,p.expires_at]).map(s=>Date.parse(s ?? ''))
      .filter(t=>t>now).sort((a,b)=>a-b)[0];
    const timer = next ? setTimeout(()=>void refresh(),Math.min(next-now+50,2147483647)) : undefined;
    return () => {active=false;clearInterval(interval);clearTimeout(timer);};
  }, [store, data, refresh]);

  const actions = useMemo(() => {
    async function run<T>(work: () => Promise<T>): Promise<{ value: T } | null> {
      try {
        setSaving(n => n + 1);
        const value = await work();
        setError(null);
        await refresh();
        return { value };
      } catch (e) {
        fail(e);
        // Never replay a failed write. Its response may have been lost after a commit.
        if (store.mode === 'cloud') void refresh();
        return null;
      } finally {
        setSaving(n => n - 1);
      }
    }
    return {
      insert: async <K extends TableName>(table: K, row: Draft<K>) => (await run(() => store.insert(table, row)))?.value ?? null,
      update: async <K extends TableName>(table: K, id: string, patch: Draft<K>) => {
        const task = table === 'tasks' && snapshot.current?.tasks.find(t => t.id === id);
        if (task && needsRetest(task, patch as Partial<Task>)) {
          if (!await confirmRetest(task.title)) return false;
          if (store.mode === 'local' || 'retested_at' in task) {
            patch = { ...patch, retested_at: new Date().toISOString() };
          }
        }
        return !!(await run(() => store.update(table, id, patch, task ? task.edit_version : undefined)));
      },
      remove: async (table: TableName, id: string) => !!(await run(() => store.remove(table, id))),
      addMember: async (email: string, role: Role, name: string) => !!(await run(() => store.addMember(email, role, name))),
      refresh, fail, dismissError: () => setError(null),
    };
  }, [store, refresh, fail, confirmRetest]);

  if (!data) return <>{fallback(error, () => { setError(null); void refresh(); })}</>;
  const role = data.members.find((m) => m.user_id === data.userId)?.role;
  // Old cloud snapshots do not include these columns until the migration runs.
  const qualityEnabled = store.mode === 'local' || !data.tasks.length || 'severity' in data.tasks[0]!;
  return <Context.Provider value={{ ...actions, store, data, qualityEnabled, sync, error, canEdit: !!role && role !== 'viewer' }}>{children}</Context.Provider>;
}
