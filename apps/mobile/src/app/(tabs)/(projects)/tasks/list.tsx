import { activeProjectWork, BOARD_GROUPS, byPosition, filterTasks, progress, type DueFilter, type TaskFilter } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { BoardSection, StatusBar } from '../../../../components/Board';
import { CreateMenu } from '../../../../components/CreateMenu';
import { Filter, ProjectSearchRow } from '../../../../components/Filters';
import { TaskRow } from '../../../../components/TaskRow';
import { Tickets } from '../../../../components/Tickets';
import { Button, Empty, Screen, SearchField, Segmented, T } from '../../../../components/ui';
import { shareWork } from '../../../../lib/share';

type Params = { view?: string; project?: string; status?: string; priority?: string; due?: string; person?: string; ticketStatus?: string };

const completed = (task: {completed_at?:string|null;submitted_at?:string|null;created_at:string}) =>
  Date.parse(task.completed_at ?? task.submitted_at ?? task.created_at);
const VIEWS = [{ id: 'tasks', label: 'Tasks' }, { id: 'tickets', label: 'QA tickets' }];

export default function TaskList() {
  const { data: workspace, store, fail } = useWorkspace();
  // Filters live in the address, so Home can open this tab already narrowed down.
  const asked = useLocalSearchParams<Params>();
  const data = activeProjectWork(workspace);
  const [query, setQuery] = useState('');
  const project = data.projects.find((p) => p.id === asked.project);
  const filter: TaskFilter = {
    query, status: (asked.status ?? '') as TaskFilter['status'], priority: '',
    due: (asked.due ?? '') as DueFilter, person: asked.person ?? '',
  };
  const set = (patch: Params) => router.setParams(patch);
  const all = project ? data.tasks.filter((t) => t.project_id === project.id) : data.tasks;
  const shown = filterTasks(all, filter).sort((a,b)=>a.status==='done' && b.status==='done' ? completed(b)-completed(a) : a.status==='done' ? 1 : b.status==='done' ? -1 : byPosition(a,b));
  const filtering = Object.values(filter).some(Boolean);
  const scoped = !!(filter.due || filter.person || filter.status);
  const count = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;

  const tabs = <Segmented label="Show" value={asked.view === 'tickets' ? 'tickets' : 'tasks'} onChange={(view) => set({ view, ticketStatus: '' })} options={VIEWS} />;
  const tickets = asked.view === 'tickets';
  const header = <Stack.Screen options={{ title: tickets ? 'QA tickets' : project?.name || 'Tasks', headerRight: () => <CreateMenu project={project?.id} /> }} />;
  const searchTasks = all.length > 10 || !!query;
  const projectPicker = data.projects.length > 1 && <Filter plain label="Project" value={project?.id ?? 'all'} onChange={id => set({ project: id })}
      options={[{ id: 'all', label: 'All projects' }, ...data.projects.map(p => ({ id: p.id, label: p.name }))]} />;
  if (tickets) return <>{header}
    <Tickets tabs={tabs} projectPicker={projectPicker} project={project?.id ?? ''} status={asked.ticketStatus ?? ''} onStatus={ticketStatus => set({ ticketStatus })} />
  </>;

  return (
    <>
      {header}
      <Screen tools={<>
        {tabs}
        <ProjectSearchRow picker={projectPicker}
          search={searchTasks && <SearchField label="Search tasks" value={query} onChangeText={setQuery} />} />
        {scoped && <Button kind="quiet" label="Show all tasks" onPress={() => { setQuery(''); set({ status: '', priority: '', due: '', person: '' }); }} />}
      </>}>
        {!data.projects.length ? (
          <>
            <Empty icon="folder-outline">Create a project to start listing your tasks.</Empty>
          </>
        ) : (
          <>
            <T tone="muted">{project?.name ? `${project.name} · ` : ''}{progress(all)}% of work items done including QA</T>
            {filtering && !shown.length ? <Empty icon="search">No tasks match these filters.</Empty> : BOARD_GROUPS.map((group) => {
              const items = shown.filter((t) => group.statuses.includes(t.status));
              if (filtering && !items.length) return null;
              return (
                <BoardSection key={`${project?.id ?? 'all'}-${group.id}`} title={group.title} color={group.color} count={count(items.length)} footer={<StatusBar tasks={items} />}>
                  {!items.length && <T key="none" tone="muted" style={{ padding: 16 }}>No tasks.</T>}
                  {items.map((t) => <TaskRow key={t.id} task={t} showProject={!project} />)}
                </BoardSection>
              );
            })}
            {project && <Button label="Meetings" kind="quiet" onPress={() => router.navigate({ pathname: '/meetings', params: { project: project.id, view: 'meetings' } })} />}
            {project && <Button label="Share this project (view only)" kind="quiet" onPress={() => void shareWork(workspace, store, { projects: [project.id], meetings: [] }, project.name).catch(fail)} />}
          </>
        )}
      </Screen>
    </>
  );
}
