import { CHAT_HISTORY, uuid, workspaceChat, type ChatMessage } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';

// Device previews are separate from authenticated chat, even during network failures.
async function previewHistory(key: string, id: string): Promise<ChatMessage[]> {
  const history: ChatMessage[] = JSON.parse((await AsyncStorage.getItem(key)) ?? '[]');
  return history.filter(m => m.workspace_id === id && typeof m.body === 'string').slice(-CHAT_HISTORY);
}

export function useChat() {
  const { data, canEdit, store } = useWorkspace();
  const id = data.workspace.id;
  const local = store.mode === 'local';
  const key = 'cohivra.chat.' + id;
  const chat = useMemo(() => !local && supabase ? workspaceChat(supabase, id) : null, [local, id]);
  const [avatar, setAvatar] = useState<string>();
  const [messages, setMessages] = useState<ChatMessage[]>();
  const [offline, setOffline] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const posting = useRef(false);

  const refresh = useCallback(async () => {
    const version = ++request.current;
    try {
      if (!local && !chat) throw new Error('Missing cloud connection');
      const rows = chat ? await chat.history() : await previewHistory(key, id);
      if (version !== request.current) return;
      setMessages(rows);
      setOffline(false);
    } catch {
      if (version === request.current) setOffline(true);
    }
  }, [chat, id, key, local]);

  useEffect(() => {
    if (!chat || !supabase) return;
    let active = true;
    void supabase.from('workspaces').select('web_avatar').eq('id', id).maybeSingle().then(({ data }) => {
      if (active && data?.web_avatar?.startsWith('data:image/jpeg;base64,/9j/')) setAvatar(data.web_avatar);
    });
    return () => { active = false; };
  }, [chat, id]);

  useEffect(() => {
    let active = true;
    const sync = () => { if (active) void refresh(); };
    sync();
    const unsubscribe = chat?.subscribe(sync);
    const resume = AppState.addEventListener('change', state => {
      active = state === 'active';
      if (active) sync();
    });
    const timer = chat && setInterval(sync, 30000);
    const invalidate = () => { request.current++; };
    return () => {
      active = false;
      invalidate();
      resume.remove();
      if (timer) clearInterval(timer);
      unsubscribe?.();
    };
  }, [chat, refresh]);

  async function send(text: string) {
    const body = text.trim();
    if (!canEdit || !messages || !body || posting.current) return false;
    posting.current = true;
    setSending(true);
    setFailed(false);
    try {
      if (local) {
        const message = { id: uuid(), workspace_id: id, author_id: data.userId, body, created_at: new Date().toISOString() };
        await AsyncStorage.setItem(key, JSON.stringify([...messages, message].slice(-CHAT_HISTORY)));
      } else {
        if (!chat) throw new Error('Missing cloud connection');
        await chat.send(body);
      }
      void refresh();
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      posting.current = false;
      setSending(false);
    }
  }

  return { messages, offline, refresh, send, sending, failed, local, avatar };
}
