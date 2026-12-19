import type { SupabaseClient } from '@supabase/supabase-js';

export type ChatMessage = {
  id: string;
  workspace_id: string;
  author_id: string;
  body: string;
  created_at: string;
};

export const CHAT_HISTORY = 100;
export const CHAT_LENGTH = 2000;

/** Both clients read the same window. Keep chat out of the workspace snapshot. */
export function workspaceChat(db: SupabaseClient, workspaceId: string) {
  return {
    async history(): Promise<ChatMessage[]> {
      const { data, error } = await db.from('workspace_messages').select('*')
        .eq('workspace_id', workspaceId).order('created_at', { ascending: false })
        .order('id', { ascending: false }).limit(CHAT_HISTORY);
      if (error) throw error;
      return data.reverse() as ChatMessage[];
    },
    async send(text: string) {
      const body = text.trim();
      if (!body || Array.from(body).length > CHAT_LENGTH) throw new Error('Invalid message length.');
      // The database assigns the authenticated author, message ID and timestamp.
      const { error } = await db.from('workspace_messages').insert({ workspace_id: workspaceId, body });
      if (error) throw error;
    },
    subscribe(refresh: () => void) {
      const channel = db.channel('workspace-chat:' + workspaceId)
        .on('postgres_changes', {
          event: 'INSERT', schema: 'public', table: 'workspace_messages', filter: 'workspace_id=eq.' + workspaceId,
        }, refresh)
        .subscribe(status => { if (status === 'SUBSCRIBED') refresh(); });
      return () => { void db.removeChannel(channel); };
    },
  };
}
