import { useMinutes } from '../../../../lib/documents';
import { canPublish, formatDateTime, meetingGroups, type Meeting } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useState, type ReactNode } from 'react';
import { CreateTrigger } from '../../../../components/CreateMenu';
import { BoardSection } from '../../../../components/Board';
import { Filter } from '../../../../components/Filters';
import { Button, Empty, Group, Row, Screen, SearchField, TabsLine, BarButton, T, HeaderFill } from '../../../../components/ui';
import { HubFeed } from '../../../../components/HubFeed';

const open = (id: string) => router.push({ pathname: '/meeting/[id]', params: { id } });

type Section = 'announcements' | 'meetings' | 'minutes';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'announcements', label: 'Announcements' }, { id: 'meetings', label: 'Meetings' }, { id: 'minutes', label: 'Minutes' },
];

export default function TeamHub() {
  const { data, canEdit } = useWorkspace();
  const asked = useLocalSearchParams<{ view?: string; project?: string; post?: string }>();
  const view = SECTIONS.find(s => s.id === asked.view)?.id ?? (asked.project ? 'meetings' : 'announcements');
  const project = data.projects.find((p) => p.id === asked.project)?.id ?? '';
  const minutes = useMinutes();
  const [menu, setMenu] = useState<'create' | 'minutes' | null>(null);
  const [compose, setCompose] = useState(0);
  if (asked.view === 'documents' || asked.view === 'files') return <Redirect href={{ pathname: '/documents', params: { view: asked.view, project } }} />;
  function change(next: Section) {
    setMenu(null);
    setCompose(0);
    router.setParams({ view: next, post: '' });
  }
  const newMeeting = () => { setMenu(null); router.push({ pathname: '/new-meeting', params: { project } }); };
  const eligible = menu === 'minutes' ? data.meetings.filter(m => (!project || m.project_id===project) && m.status!=='cancelled' && !minutes.existing(m)) : [];
  return <>
    <Stack.Screen options={{ title: 'Team Hub', headerRight: canEdit ? () =>
      <CreateTrigger open={!!menu} onPress={() => setMenu(menu ? null : "create")} /> : undefined }} />
    <View style={{ paddingHorizontal: 16, paddingBottom: 6, gap: 8 }}>
      <HeaderFill />
      <TabsLine options={SECTIONS} value={view} onChange={change} />
      {menu === 'create' && <Group>
        {canPublish(data) && <Row title="New announcement" onPress={() => {
          setMenu(null); router.setParams({view:'announcements',post:''}); setCompose(n=>n+1);
        }} />}
        <Row title="New meeting" onPress={newMeeting} />
        <Row title="New meeting minutes" onPress={() => setMenu('minutes')} />
      </Group>}
    </View>
    {menu === 'minutes' ? <Screen>
      {eligible.length ? <Group>{eligible.map(m=><Row key={m.id} title={m.title} subtitle={formatDateTime(m.starts_at)}
        onPress={()=>{setMenu(null); void minutes.open(m);}} />)}</Group>
        : <><Empty icon="calendar-outline">No meetings need minutes.</Empty><Button label="New meeting" onPress={newMeeting} /></>}
    </Screen> : view === 'announcements' ? <HubFeed key={asked.post} post={asked.post} compose={compose} />
      : <Meetings key={view} minutesOnly={view==='minutes'} project={project} controls={data.projects.length > 1 &&
        <Filter plain label="Project" value={project} onChange={id => router.setParams({ project: id })}
          options={[{ id: '', label: 'All projects' }, ...data.projects.map(p => ({ id: p.id, label: p.name }))]} />} />}
  </>;
}

function Meetings({ project, controls, minutesOnly }: { project: string; controls: ReactNode; minutesOnly: boolean }) {
  const { data, canEdit } = useWorkspace();
  const [query, setQuery] = useState('');
  const matches = (m: Meeting) => (!project || m.project_id === project)
    && [m.title, m.description, m.location, m.agenda, m.minutes, m.decisions, ...data.pages.filter((p) => p.meeting_id === m.id).map((p) => p.excerpt)]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const filtering = !!(query || project);
  const minutes = useMinutes();
  const listed = data.meetings.filter(m => matches(m) && (!minutesOnly || minutes.existing(m)));
  const groups = meetingGroups(listed).filter(g => g.meetings.length);
  const row = (m: Meeting) => {
    const written = minutes.existing(m);
    if (minutesOnly) return <Row key={m.id} title={m.title} subtitle={formatDateTime(m.starts_at)} onPress={()=>void minutes.open(m)} />;
    const projectName = data.projects.find(p=>p.id===m.project_id)?.name;
    return <Row key={m.id} title={m.title} subtitle={projectName} onPress={() => open(m.id)}>
      <View style={{paddingHorizontal:14,paddingBottom:8,gap:4}}>
        <T tone="muted" size="caption">{formatDateTime(m.starts_at)}</T>
        <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
          <T tone="muted" size="caption">Tasks · {data.tasks.filter(t=>t.meeting_id===m.id).length}</T>
          {(written || canEdit) && <BarButton label={written ? 'Minutes' : 'Write minutes'} onPress={()=>void minutes.open(m)} />}
        </View>
      </View>
    </Row>;
  };

  return (
    <>
      <Screen tools={(controls || data.meetings.length > 10 || !!query) && <>
        {controls}
        {(data.meetings.length > 10 || !!query) && <SearchField label="Search meetings and notes" value={query} onChangeText={setQuery} />}
      </>}>
        {!groups.length ? (
          <Empty icon="calendar-outline">{minutesOnly ? 'No meeting minutes here yet.' : filtering ? 'No meetings match these filters.' : 'No meetings yet.'}</Empty>
        ) : groups.map((g) => (
          <BoardSection key={g.id} title={g.title} color={g.color} count={g.meetings.length + (g.meetings.length === 1 ? ' meeting' : ' meetings')} closed={g.id === 'cancelled'}>
            {g.meetings.map(row)}
          </BoardSection>
        ))}
      </Screen>
    </>
  );
}
