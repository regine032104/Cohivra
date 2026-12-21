import type { SupabaseClient } from '@supabase/supabase-js';
import { createCloudNotifications } from './cloudNotifications';
import { safeFileName, uuid, type CohivraStore } from './store';
import type { Invite, Member, Role, Snapshot, TableName, Workspace } from './types';

const TABLES: TableName[] = ['projects', 'sprints', 'tasks', 'comments', 'meetings', 'recordings', 'documents', 'library_references', 'pages', 'document_folders', 'announcements', 'announcement_events'];
const PAGE = 1000;

export async function listWorkspaces(db: SupabaseClient): Promise<Workspace[]> {
  const { data, error } = await db.from('workspaces').select('id,name,created_at,time_zone').order('created_at');
  if (error) throw new Error(error.message);
  return data as Workspace[];
}

/** Creates a workspace owned by the signed-in person and gives back its id. */
export async function createWorkspace(db: SupabaseClient, name: string): Promise<string> {
  const { data, error } = await db.rpc('create_workspace', { workspace_name: name });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Deadlines and reminders are read in this time zone, for everyone in the workspace. Owners and admins can change it. */
export async function setWorkspaceZone(db: SupabaseClient, workspaceId: string, zone: string): Promise<void> {
  const { data, error } = await db.from('workspaces').update({ time_zone: zone }).eq('id', workspaceId).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Only an owner or admin can change the time zone.');
}

export interface InvitePreview { status: 'valid' | 'expired' | 'revoked' | 'accepted' | 'invalid'; workspace_name?: string; role?: Role; invited_by?: string; email_hint?: string; matches_me?: boolean | null }
export interface WaitingInvite { token: string; workspace_name: string; role: Role; expires_at: string }

/** What an invitation link is for, safe to show before signing in. The full address is never shown. */
export async function invitePreview(db: SupabaseClient, token: string): Promise<InvitePreview> {
  const { data, error } = await db.rpc('invite_preview', { invite_token: token });
  if (error) return { status: 'invalid' };
  return data as InvitePreview;
}

const INVITE_ERRORS: Record<string, string> = {
  sign_in_required: 'Sign in first, then open the invitation again.',
  invite_invalid: 'This invitation link is not valid. Ask the person who invited you for a new one.',
  invite_wrong_account: 'This invitation was sent to a different Gmail address. Sign out and sign in with the address it was sent to.',
  invite_revoked: 'This invitation was cancelled. Ask the person who invited you for a new one.',
  invite_expired: 'This invitation has expired. Ask the person who invited you for a new one.',
  invite_used: 'This invitation was already used by someone else.',
};
/** Turns the server's reason for refusing an invitation into a sentence a person can act on. */
export const inviteErrorMessage = (message: string) => {
  const code = Object.keys(INVITE_ERRORS).find((c) => message.includes(c));
  return code ? INVITE_ERRORS[code]! : message;
};

/** Accepts an invitation as the signed-in person. Gives back the workspace they joined. */
export async function acceptInvite(db: SupabaseClient, token: string): Promise<{ status: 'joined' | 'already_member'; workspace_id: string; role?: Role }> {
  const { data, error } = await db.rpc('accept_invite', { invite_token: token });
  if (error) throw new Error(inviteErrorMessage(error.message));
  return data as { status: 'joined' | 'already_member'; workspace_id: string; role?: Role };
}

/** Invitations waiting for the signed-in person's confirmed email address. */
export async function myInvites(db: SupabaseClient): Promise<WaitingInvite[]> {
  const { data, error } = await db.rpc('my_invites');
  return error ? [] : (data as WaitingInvite[]);
}

/** Ties Google's own account number to the signed-in person, so signing in again never makes a second account. */
export async function syncGoogleIdentity(db: SupabaseClient): Promise<void> {
  await db.rpc('sync_google_identity');
}

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Supabase-backed store. Access control is enforced by row level security, not here. */
export function createCloudStore(db: SupabaseClient, workspace: Workspace, userId: string): CohivraStore {
  async function all(table: TableName): Promise<unknown[] | null> {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const result = await db.from(table).select('*').eq('workspace_id', workspace.id).order('created_at').order('id').range(from, from + PAGE - 1);
      // Older deployments can still open the workspace before the new tables are installed.
      if (['PGRST205', '42P01'].includes(result.error?.code ?? '')) {
        if (table === 'document_folders') return [];
        if (table === 'announcements' || table === 'announcement_events') return null;
      }
      const page: unknown[] = check(result) ?? [];
      rows.push(...page);
      if (page.length < PAGE) return rows;
    }
  }

  return {
    mode: 'cloud',
    async announcementVersions() {
      const versions: string[] = [];
      for (let from = 0; ; from += PAGE) {
        const rows = check(await db.from('announcements').select('id,revision').eq('workspace_id',workspace.id)
          .order('id').range(from,from+PAGE-1)) ?? [];
        versions.push(...rows.map(row=>row.id+':'+row.revision));
        if (rows.length < PAGE) return versions;
      }
    },
    notifications: createCloudNotifications(db, workspace.id, userId),
    async load() {
      const [members, tables] = await Promise.all([
        db.from('workspace_members').select('*,profile:profiles(full_name,email)').eq('workspace_id', workspace.id),
        Promise.all(TABLES.map(all)),
      ]);
      const list = (check(members) ?? []) as unknown as (Omit<Member, 'full_name' | 'email'> & { display_name?: string | null; profile: { full_name: string; email: string } | null })[];
      return {
        workspace, userId,
        members: list.map(({ profile, display_name, ...m }) => ({ ...m, full_name: display_name ?? profile?.full_name ?? 'Member', email: profile?.email ?? '' })),
        announcementsUnavailable: tables[TABLES.indexOf('announcements')] === null,
        feedUnavailable: tables[TABLES.indexOf('announcement_events')] === null,
        ...Object.fromEntries(TABLES.map((t, i) => [t, tables[i] ?? []])),
      } as Snapshot;
    },
    async insert(table, row) {
      return check(await db.from(table).insert({ ...row, workspace_id: workspace.id } as never).select().single()) as never;
    },
    async update(table, id, patch, expectedTaskVersion) {
      // Selecting the row back surfaces writes that row level security silently filtered out.
      const query = db.from(table).update(patch as never).eq('id', id);
      if (table === 'tasks' && expectedTaskVersion !== undefined) query.eq('edit_version', expectedTaskVersion);
      const rows = check(await query.select('id'));
      if (!rows?.length && expectedTaskVersion !== undefined) {
        throw new Error('This item changed or is no longer editable. Review the latest version before saving again.');
      }
      if (!rows?.length) throw new Error('You do not have permission to change this, or it no longer exists.');
    },
    async remove(table, id) {
      const rows = check(await db.from(table).delete().eq('id', id).select()) as { path?: string }[] | null;
      if (!rows?.length) throw new Error('You do not have permission to delete this, or it no longer exists.');
      if ((table === 'documents' || table === 'recordings') && rows[0].path) check(await db.storage.from(table).remove([rows[0].path]));
    },
    async upload(bucket, filename, data, mime) {
      const folder = bucket === 'announcement-files' ? workspace.id + '/' + userId : workspace.id;
      const path = `${folder}/${uuid()}-${safeFileName(filename)}`;
      check(await db.storage.from(bucket).upload(path, data, { contentType: mime }));
      return path;
    },
    async fileUrl(bucket, path) {
      return check(await db.storage.from(bucket).createSignedUrl(path, 300))?.signedUrl ?? null;
    },
    async readBody(id) {
      const row = check(await db.from('page_bodies').select('body').eq('workspace_id', workspace.id).eq('id', id).maybeSingle()) as { body: string } | null;
      return row?.body ?? null;
    },
    async writeBody(id, body) {
      check(await db.from('page_bodies').upsert({ id, workspace_id: workspace.id, body } as never));
    },
    async removeBody(id) {
      check(await db.from('page_bodies').delete().eq('id', id));
    },
    async addMember(email, role) {
      check(await db.rpc('create_invite', { target_workspace: workspace.id, member_email: email, member_role: role }));
    },
    async invite(email, role, details) {
      const args = { target_workspace: workspace.id, member_email: email, member_role: role };
      const result = details
        ? await db.rpc('create_invite_with_details', { ...args, invitee_name: details.display_name ?? null, invitee_position: details.position ?? null })
        : await db.rpc('create_invite', args);
      const made = check(result) as { token: string };
      return { token: made.token };
    },
    async invites() {
      return (check(await db.from('workspace_invites').select('*').eq('workspace_id', workspace.id).is('revoked_at', null).is('accepted_at', null).order('created_at')) ?? []) as Invite[];
    },
    async cancelInvite(email) {
      check(await db.rpc('revoke_invite', { target_workspace: workspace.id, member_email: email }));
    },
    subscribe(onChange) {
      // Keep the rest of the workspace live on servers that still lack the feed migration.
      const channel = db.channel(`workspace:${workspace.id}:${uuid()}`);
      const feed = db.channel(`announcement-events:${workspace.id}:${uuid()}`);
      for (const table of [...TABLES, 'workspace_members']) {
        const target = table === 'announcement_events' ? feed : channel;
        target.on('postgres_changes', { event: '*', schema: 'public', table, filter: `workspace_id=eq.${workspace.id}` }, onChange);
        // Supabase cannot filter delete events, so listen for all of them; the reload stays scoped to this workspace.
        target.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, onChange);
      }
      channel.subscribe();
      feed.subscribe();
      return () => { void db.removeChannel(channel); void db.removeChannel(feed); };
    },
  };
}
