import { PRIORITIES, priorityLabel, projectKey, QA_TEMPLATE, SEVERITIES, type Priority, type Task } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Filter } from '../components/Filters';
import { toDate } from '../lib/dates';
import { Card, Button, Chips, Input, Screen, T } from '../components/ui';

export default function NewTask() {
  const { data, insert, canEdit, qualityEnabled } = useWorkspace();
  const asked = useLocalSearchParams<{ project?: string; kind?: string }>();
  const ticket = asked.kind === 'ticket';
  const projects = data.projects.filter(p => !p.archived_at);
  const [project, setProject] = useState(() => projects.find(p => p.id === asked.project)?.id ?? (projects.length === 1 ? projects[0].id : ''));
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState(false);
  const [description, setDescription] = useState('');
  const [assignee, setAssignee] = useState('');
  const [due, setDue] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [severity, setSeverity] = useState<Task['severity']>(null);
  const badDate = !!due.trim() && !toDate(due);
  const [busy, setBusy] = useState(false);
  const firstTicket = ticket && !data.projects.length;
  const selected = projects.length === 1 ? projects[0] : projects.find(p => p.id === project);
  const ready = canEdit && !busy && !badDate && !!title.trim() && (!!selected || firstTicket);

  async function create() {
    if (!ready) return;
    setBusy(true);
    try {
      const projectId = selected?.id ?? (await insert('projects', { name: 'General', key: projectKey('General', []) }))?.id;
      if (!projectId) return;
      const task = await insert('tasks', {
        project_id: projectId, title: title.trim(), status: 'todo', priority, description: description.trim(),
        assignee_id: assignee || null, due_date: due.trim() || null,
        ...(ticket && severity && { severity }),
        ...(ticket && { type: 'bug' as const }),
      });
      if (task) router.replace({ pathname: ticket ? '/ticket/[id]' : '/task/[id]', params: { id: task.id } });
    } finally {
      setBusy(false);
    }
  }

  return <Screen>
    <Stack.Screen options={{ title: ticket ? 'New ticket' : 'New task' }} />
    <Card>
    <Input label={ticket ? 'Ticket title' : 'Task title'} value={title} onChangeText={setTitle} autoFocus />
    {projects.length > 1 ? <Filter label="Project" value={project} onChange={setProject}
      options={[{ id: '', label: 'Select a project' }, ...projects.map(p => ({ id: p.id, label: p.name }))]} />
      : <T tone="muted">{firstTicket ? 'This ticket will create a General project.' : selected?.name ?? 'Create a project first.'}</T>}
    <Button kind="quiet" label={details ? 'Hide details' : 'Details · optional'} onPress={() => setDetails(!details)} />
    {details && <>
      <Input label={ticket ? 'Issue details' : 'Requirements and acceptance criteria'} multiline value={description} onChangeText={setDescription} />
      {ticket && !description.trim() && <Button kind="quiet" label="Use QA template" onPress={() => setDescription(QA_TEMPLATE)} />}
      {ticket && qualityEnabled && <Chips label="Severity" value={severity ?? ''} onChange={value => setSeverity(value || null)}
        options={[{id: '' as const, label: 'Unset'}, ...SEVERITIES.map(id => ({ id, label: id }))]} />}
      <T size="caption" tone="muted">Assigned to</T>
      <Filter plain label="Assigned to" value={assignee} onChange={setAssignee}
        options={[{id:'',label:'Unassigned'}, ...data.members.map(person => ({id:person.user_id, label:person.full_name}))]} />
      <Input label="Due date (YYYY-MM-DD)" value={due} keyboardType="numbers-and-punctuation" onChangeText={setDue} />
      <Chips label="Priority" value={priority} onChange={setPriority} options={[...PRIORITIES].reverse().map(id => ({id, label:priorityLabel(id)}))} />
    </>}
    {badDate && <T tone="danger">Enter a valid due date in Details, for example 2026-12-31.</T>}
    <Button label={ticket ? 'Create ticket' : 'Create task'} disabled={!ready} onPress={() => void create()} />
    </Card>
  </Screen>;
}
