import { attention, formatDateTime, isTicket, progress } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from "react";
import { HomeSearch } from '../../../components/BrandPanel';
import { TaskRow } from '../../../components/TaskRow';
import { Button, Empty, Group, Heading, IconButton, Row, Screen, IconTile } from '../../../components/ui';

/** Opens the Projects tab narrowed to what was tapped. Every filter is set, so none lingers from before. */
const showTasks = (patch: { project?: string; status?: string; due?: string }) =>
  router.navigate({ pathname: '/tasks', params: { view: 'tasks', board: 'table', project: 'all', status: '', priority: '', due: '', person: '', ...patch } });

export default function Home() {
  const { data, canEdit } = useWorkspace();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const { today, late, timeline, meetings, issues, open, shown } = attention(data, now);
  return (
    <>
      <Stack.Screen options={{ title: data.workspace.name, headerRight: () => <IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} /> }} />
      <Screen>
        <HomeSearch now={now} />
        <Heading>Needs attention</Heading>
        {!shown.size && !meetings.length && <Empty icon="calendar-outline">No deadlines, scheduled meetings or open QA issues.</Empty>}
        <Group>
          {timeline.map(item => {
            if ('task' in item) return <TaskRow key={item.task.id} task={item.task} showProject />;
            const m = item.meeting;
            return (
              <Row key={m.id} leading={<IconTile name="calendar-outline" />} title={m.title} subtitle={['Meeting', formatDateTime(m.starts_at), m.location].filter(Boolean).join(' · ')}
                onPress={() => router.push({ pathname: '/meeting/[id]', params: { id: m.id } })} />
            );
          })}
        </Group>
        {!data.projects.length && canEdit && <Button label="New project" onPress={() => router.push('/new-project')} />}
        <Heading>All work</Heading>
        <Group>
          <Row title={`Overdue (${late.length + issues.filter(t => t.due_date && t.due_date < today).length})`} onPress={() => showTasks({ due:'overdue' })} />
          <Row title={`Open tasks (${open.length})`} onPress={() => showTasks({ status:'open' })} />
          <Row title={`Done (${data.tasks.filter(t => t.status === 'done').length})`} onPress={() => showTasks({ status:'done' })} />
          <Row title="Meetings" onPress={() => router.navigate({ pathname: '/meetings', params: { view: 'meetings', project: '' } })} />
          <Row title={`QA tickets (${data.tasks.filter(isTicket).length})`} onPress={() => router.navigate({ pathname:'/tasks', params:{ view:'tickets', project:'all', ticketStatus:'' } })} />
        </Group>
        {!!data.projects.length && <Heading>Project progress</Heading>}
        <Group>
          {data.projects.map((p) => {
            const tasks = data.tasks.filter((t) => t.project_id === p.id);
            return <Row key={p.id} title={p.name} subtitle={`${progress(tasks)}% done · ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`} onPress={() => showTasks({ project: p.id })} />;
          })}
        </Group>
      </Screen>
    </>
  );
}
