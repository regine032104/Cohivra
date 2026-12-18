import { memberName, PRIORITIES, priorityColors, priorityLabel, projectKey, space, statusColors, statusLabel, STATUSES, type Priority } from '@cohivra/shared';
import { visibleTickets } from '../lib/tickets';
import { useWorkspace } from '@cohivra/shared/react';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { AddLine, Pill } from './Board';
import { Filter, FilterBar } from './Filters';
import { Empty, Group, Row, Screen, SearchField, T } from './ui';

export function Tickets({ tabs, project, onProject, status, onStatus }: {
  tabs: ReactNode; project: string; onProject: (id: string) => void; status: string; onStatus: (value: string) => void;
}) {
  const { data, insert, canEdit } = useWorkspace();
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const filtering = !!(query || priority || status);
  const shown = visibleTickets(data, { project, status, priority, query });
  const open = (id: string) => router.push({ pathname: '/ticket/[id]', params: { id } });

  async function add(title: string) {
    // A first ticket should not require setting up a project beforehand.
    const projectId = project || data.projects[0]?.id || (await insert('projects', { name: 'General', key: projectKey('General', []) }))?.id;
    const ticket = projectId ? await insert('tasks', { project_id: projectId, title, type: 'bug' }) : null;
    if (ticket) open(ticket.id);
    return !!ticket;
  }

  return (
    <Screen tools={<>
      {tabs}
      <SearchField label="Search tickets" value={query} onChangeText={setQuery} />
      <FilterBar active={filtering} onClear={() => { setQuery(''); onStatus(''); setPriority(''); }}>
        {!!data.projects.length && <Filter label="Project" value={project} onChange={onProject} options={[{ id: '', label: 'All projects' }, ...data.projects.map((p) => ({ id: p.id, label: p.name }))]} />}
        <Filter plain label="Status" value={status} onChange={onStatus} options={[{ id: '', label: 'All statuses' }, { id: 'open', label: 'Open' }, ...STATUSES]} />
        <Filter label="Priority" value={priority} onChange={setPriority} options={[{ id: '', label: 'Any priority' }, ...PRIORITIES.map((p) => ({ id: p, label: priorityLabel(p) }))]} />
      </FilterBar>
    </>}>
      {canEdit && <Group><AddLine label="New ticket" onAdd={add} /></Group>}
      <T tone="muted">{shown.length} QA {shown.length === 1 ? 'ticket' : 'tickets'}</T>
      <Group>
        {shown.map((t) => (
          <Row key={t.id} title={t.title} subtitle={[data.projects.find((p) => p.id === t.project_id)?.name, t.assignee_id && memberName(data, t.assignee_id)].filter(Boolean).join(' · ')} onPress={() => open(t.id)}
            trailing={<View style={{ gap: space.xs, paddingRight: space.md, paddingVertical: space.sm }}><Pill label={statusLabel(t.status)} colors={statusColors[t.status]} /><Pill label={priorityLabel(t.priority)} colors={priorityColors[t.priority]} /></View>} />
        ))}
      </Group>
      {!shown.length && <Empty icon="pricetag-outline">{filtering ? 'No tickets match these filters.' : 'No QA tickets here yet.'}</Empty>}
    </Screen>
  );
}
