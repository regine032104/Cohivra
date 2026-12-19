import { activeProjectWork, workSummary, attention, formatDateTime, isOverdue, progress, recentAnnouncements } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from "react";
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { gauge } from '../../../lib/palette';
import { AlertRow, useAlerts } from '../../../components/Alerts';
import { HomeSearch } from '../../../components/BrandPanel';
import { AttentionTask } from '../../../components/TaskRow';
import { BarButton, Empty, Group, Heading, Row, Screen, SectionTitle, IconTile, useColors } from '../../../components/ui';

/** Opens the Projects tab narrowed to what was tapped. Every filter is set, so none lingers from before. */
const showTasks = (patch: { project?: string; status?: string; due?: string }) =>
  router.navigate({ pathname: '/tasks/list', params: { view: 'tasks', project: 'all', status: '', priority: '', due: '', person: '', ...patch } });

export default function Home() {
  const { data: workspace } = useWorkspace();
  const data = activeProjectWork(workspace);
  const c = useColors();
  const { items, unread } = useAlerts();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const { today, timeline, meetings, issues, open, shown } = attention(data, now);
  const moreTasks = open.filter(t=>!shown.has(t.id));
  const [latest] = recentAnnouncements(data);
  const newAlerts = items?.filter(item => !item.read_at).slice(0, 3);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.canvas }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Screen tools={<HomeSearch now={now} />}>
        {latest && <Group>
          <Row title="Announcements" subtitle={latest?.title} leading={<IconTile name="megaphone-outline" />}
            onPress={() => router.push('/announcements')} />
        </Group>}
        <SectionTitle title="Needs attention" action="Meeting minutes" onPress={()=>router.navigate('/meetings?view=minutes&project=')} />
        {!shown.size && !meetings.length && <Empty icon="checkmark-circle-outline">No deadlines, scheduled meetings or open QA issues.</Empty>}
        <Group>
          {timeline.map(item => {
            if ('task' in item) return <AttentionTask key={item.task.id} task={item.task} />;
            const m = item.meeting;
            return (
              <Row key={m.id} leading={<IconTile name="calendar-outline" />} title={m.title} subtitle={['Meeting', formatDateTime(m.starts_at), m.location].filter(Boolean).join(' · ')}
                onPress={() => router.push({ pathname: '/meeting/[id]', params: { id: m.id } })} />
            );
          })}
        </Group>

        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap'}}>
          <BarButton label={'All overdue (' + open.filter(t=>isOverdue(t,today)).length + ')'} onPress={() => showTasks({due:'overdue'})} />
          <BarButton label={'Meetings (' + meetings.length + ' upcoming)'} onPress={() => router.navigate('/meetings?view=meetings&project=')} />
          <BarButton label={'Open QA (' + issues.length + ')'} onPress={() => router.navigate('/tasks/list?view=tickets&project=all&ticketStatus=open')} />
        </View>
        {!!newAlerts?.length && <>
          <SectionTitle title="New for you" action={unread > 3 ? 'All '+unread+' unread' : 'See all'} onPress={()=>router.navigate('/alerts')} />
          <Group>
            {newAlerts.map(item => <AlertRow key={item.id} item={item} />)}
          </Group>
        </>}
        {!!moreTasks.length && <SectionTitle title="Active tasks" action="All tasks" onPress={()=>showTasks({})} />}
        <Group>{moreTasks.slice(0,4).map(t=><AttentionTask key={t.id} task={t} />)}</Group>
        {!!data.projects.length && <Heading>Project progress</Heading>}
        <Group>
          {data.projects.map((p) => {
            const tasks = data.tasks.filter((t) => t.project_id === p.id);
            const done = progress(tasks);
            return <Row key={p.id} title={p.name} subtitle={workSummary(tasks).label}
              onPress={() => router.push({ pathname: '/tasks/overview', params: { project: p.id } })}>
              <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:done}}
                style={{ marginHorizontal: 16, marginBottom: 14, borderRadius: 4, height: 6, backgroundColor: c.sunken, overflow: 'hidden' }}>
                <LinearGradient colors={gauge} start={{x:0,y:0}} end={{x:1,y:0}} style={{flex:1,width:(done+'%') as `${number}%`}} />
              </View>
            </Row>;
          })}
        </Group>
      </Screen>
    </SafeAreaView>
  );
}
