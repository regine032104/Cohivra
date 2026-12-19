import { announcementAlerts, targetExists, timeAgo, unreadCount, type AppNotification } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { openTask } from '../lib/documents';
import { Pressable, View } from 'react-native';
import { IconButton, IconTile, T, useColors } from './ui';

function useCenter() {
  const { data, store, refresh, fail } = useWorkspace();
  const source = store.notifications;
  const [base, setBase] = useState<AppNotification[]>();
  const [muted, setMuted] = useState(true);
  const [error, setError] = useState('');
  const [readVersion, reload] = useState(0);
  const update = useCallback(() => reload(value => value + 1), []);
  useEffect(() => {
    let active = true;
    void Promise.all([source.list(), source.getPrefs()]).then(([list, prefs]) => {
      if (!active) return;
      setBase(list);
      setMuted(prefs.muted_kinds.includes('announcement'));
      setError('');
    }, () => {
      if (active) setError('Could not load notifications.');
    });
    return () => { active = false; };
  }, [source, readVersion]);

  useEffect(() => {
    let closed = false;
    const sync = async () => {
      await source.sync?.().catch(() => {});
      if (!closed) update();
    };
    if (source.sync) void sync();
    const off = source.subscribe(update);
    const timer = source.sync ? setInterval(sync, 30000) : undefined;
    return () => { closed = true; off(); clearInterval(timer); };
  }, [source, update]);

  const items = useMemo(() => base && [...base, ...(muted ? [] : announcementAlerts(data))]
    .sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at)), [base, muted, data]);

  async function markRead(item?: AppNotification) {
    if (item?.read_at) return;
    try {
      const posts = (item ? [item] : items ?? []).filter(n => n.id.startsWith('announcement:'));
      for (const n of posts) {
        const post = data.announcements.find(p => p.id === n.id.split(':')[1]);
        if (post) await store.insert('announcement_events', { announcement_id: post.id, revision: post.revision ?? 1, kind:'dismiss', body:n.id });
      }
      if (posts.length) await refresh();
      if (!item) await source.markAllRead();
      else if (!posts.length) await source.markRead([item.id]);
      update();
    } catch (e) { fail(e); }
  }
  function open(n: AppNotification) {
    void markRead(n);
    if (!targetExists(n, data)) return fail(new Error('That item is no longer available.'));
    if (n.id.startsWith('announcement:')) return router.navigate({pathname:'/meetings',params:{view:'announcements',post:n.id.split(':')[1]}});
    const task = data.tasks.find(t => t.id === n.task_id);
    if (task) return openTask(task);
    if (n.meeting_id) return router.push({pathname:'/meeting/[id]',params:{id:n.meeting_id}});
    router.push('/settings');
  }
  return { items, unread: items ? unreadCount(items) : 0, error, markRead, open };
}

const Center = createContext<ReturnType<typeof useCenter> | null>(null);
export function AlertProvider({ children }: { children: ReactNode }) {
  const value = useCenter();
  return <Center.Provider value={value}>{children}</Center.Provider>;
}

export function useAlerts() {
  const value = useContext(Center);
  if (!value) throw new Error('Alerts require a workspace.');
  return value;
}

export function AlertRow({ item }: { item: AppNotification }) {
  const { open, markRead } = useAlerts();
  const { data } = useWorkspace();
  const c = useColors();
  const project = data.projects.find(p=>p.id===item.project_id);
  const meeting = item.meeting_id && data.meetings.find(m=>m.id===item.meeting_id);
  return <View style={{flexDirection:'row',alignItems:'flex-start',padding:12,gap:6}}>
    <Pressable accessibilityRole="button" onPress={()=>open(item)} style={{flexDirection:'row',gap:10,flex:1}}>
      <IconTile name={meeting?'calendar-outline':item.task_id?'checkbox-outline':'notifications-outline'} />
      <View style={{flex:1,gap:5}}>
        <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
          <T bold style={{flexShrink:1}}>{item.title}</T>
          {!item.read_at && <View accessible accessibilityLabel="Unread" style={{backgroundColor:c.accent,width:8,height:8,borderRadius:4}} />}
        </View>
        {!!item.body && <T size="caption" tone="muted">{item.body}</T>}
        <T tone="muted" style={{fontSize:12}}>{[project?.name,timeAgo(item.created_at)].filter(Boolean).join(' · ')}</T>
      </View>
    </Pressable>
    {!item.read_at && <IconButton label="Mark as read" tone="muted" icon="checkmark" onPress={()=>void markRead(item)} />}
  </View>;
}
