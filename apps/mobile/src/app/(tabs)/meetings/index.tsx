import { useMinutes } from '../../../lib/documents';
import { documentProjects, formatDateTime, meetingGroups, type Meeting } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { BoardSection } from '../../../components/Board';
import { Filter } from '../../../components/Filters';
import { Button, Empty, Group, IconButton, IconTile, Row, Screen, SearchField, Segmented } from '../../../components/ui';
import { WorkspaceFiles } from '../../../components/WorkspaceFiles';
import { Written } from '../../../components/Written';

type Shown = 'all' | 'attended';
const open = (id: string) => router.push({ pathname: '/meeting/[id]', params: { id } });

type Section = 'meetings' | 'documents' | 'files';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'meetings', label: 'Meetings' }, { id: 'documents', label: 'Documents' }, { id: 'files', label: 'Files' },
];

export default function MeetingsAndDocuments() {
  const { data } = useWorkspace();
  const asked = useLocalSearchParams<{ view?: string; project?: string }>();
  const view = SECTIONS.find((s) => s.id === asked.view)?.id ?? 'meetings';
  const project = data.projects.find((p) => p.id === asked.project)?.id ?? '';
  const controls = (
    <>
      <Segmented label="View" options={SECTIONS} value={view} onChange={(next) => router.setParams({ view: next, project: next === 'documents' ? '' : project })} />
      {view !== 'documents' && !!data.projects.length && <Filter plain label="Project" value={project} onChange={(id) => router.setParams({ project: id })}
        options={[{ id: '', label: 'All projects' }, ...data.projects.map((p) => ({ id: p.id, label: p.name }))]} />}
    </>
  );

  if (view === 'files') return <WorkspaceFiles project={project} controls={controls} />;
  if (view === 'documents' && !project) {
    const { archived, projects } = documentProjects(data);
    return <>
      <Stack.Screen options={{ title: 'Documents', headerRight: () => null }} />
      <Screen tools={controls}>
        {projects.length ? <Group>
          {projects.map(p => <Row key={p.id} leading={<IconTile name="folder-outline" />} title={p.name}
            subtitle={archived.has(p.id) ? 'Archived' : undefined}
            onPress={() => router.setParams({ project: p.id })} />)}
        </Group> : <Empty icon="folder-outline">Create a project to see its folder here.</Empty>}
      </Screen>
    </>;
  }
  if (view === 'documents') return <Written key={project} project={project} controls={<>
    {controls}
    <Button label="All project folders" kind="quiet" onPress={() => router.setParams({ project: '' })} />
  </>} />;
  return <Meetings project={project} controls={controls} />;
}

function Meetings({ project, controls }: { project: string; controls: ReactNode }) {
  const { data, canEdit } = useWorkspace();
  const [shown, setShown] = useState<Shown>('all');
  const [query, setQuery] = useState('');
  const matches = (m: Meeting) => (!project || m.project_id === project)
    && [m.title, m.description, m.location, m.agenda, m.minutes, m.decisions, ...data.pages.filter((p) => p.meeting_id === m.id).map((p) => p.excerpt)]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const filtering = !!(query || project);
  const listed = (shown === 'attended' ? data.meetings.filter((m) => m.attendee_ids.includes(data.userId)) : data.meetings).filter(matches);
  const groups = meetingGroups(listed).filter((g) => (shown === 'attended' ? g.id === 'past' : (g.id !== 'cancelled' || g.meetings.length) && (!filtering || g.meetings.length)));
  const minutes = useMinutes();
  const add = () => router.push({ pathname: '/new-meeting', params: { project } });
  const row = (m: Meeting) => {
    const written = minutes.existing(m);
    return <Row key={m.id} title={m.title} subtitle={formatDateTime(m.starts_at)} onPress={() => open(m.id)}
      trailing={(written || canEdit) && <Button label={written ? "Minutes" : "Write minutes"} kind="quiet" onPress={() => void minutes.open(m)} />} />;
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Meetings', headerRight: canEdit ? () => <IconButton icon="add" label="New meeting" onPress={add} /> : undefined }} />
      <Screen tools={<>
        {controls}
        <SearchField label="Search meetings and notes" value={query} onChangeText={setQuery} />
        <Segmented label="Show" value={shown} onChange={setShown} options={[{ id: 'all', label: 'All' }, { id: 'attended', label: 'I attended' }]} />
      </>}>
        {!listed.length ? (
          <Empty icon="calendar-outline">{filtering ? 'No meetings match these filters.' : shown === 'all' ? 'No meetings yet. Tap + to schedule one.' : 'No past meetings list you as an attendee.'}</Empty>
        ) : groups.map((g) => (
          <BoardSection key={`${shown}-${g.id}`} title={g.title} color={g.color} count={`${g.meetings.length}`} closed={g.id === 'cancelled'}>
            {g.meetings.map(row)}
          </BoardSection>
        ))}
      </Screen>
    </>
  );
}
