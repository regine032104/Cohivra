import { workColors, priorityColors } from '../../../../lib/palette';
import { formatDate, memberName, statusLabel, isTicket, newBody, paragraphs, PRIORITIES, priorityLabel, STATUSES, type Task } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Comments } from '../../../../components/Comments';
import { Button, Card, Chips, Empty, Fact, useColors, Input, Row, Screen, SectionTitle, Segmented, T } from '../../../../components/ui';
import { toDate } from '../../../../lib/dates';
import { useDocument } from '../../../../lib/documents';

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useWorkspace();
  const task = data.tasks.find((t) => t.id === id);
  if (task && isTicket(task)) return <Redirect href={{ pathname: '/ticket/[id]', params: { id: task.id } }} />;
  return task ? <Detail key={task.id} task={task} /> : <Screen><Empty icon="help">This task no longer exists.</Empty></Screen>;
}

function Detail({ task }: { task: Task }) {
  const { data, update, remove, canEdit, qualityEnabled } = useWorkspace();
  const { open } = useDocument();
  const [editing, setEditing] = useState(false);
  const c = useColors(), statusColors = workColors(c);
  const project = data.projects.find(p=>p.id===task.project_id);
  const [edits, setEdits] = useState<Partial<Task>>({});
  const page = data.pages.find((p) => p.task_id === task.id && p.kind === 'task');
  const write = () => void open(page, { title: task.title, kind: 'task', project_id: task.project_id, task_id: task.id }, () => newBody(task.description.trim() ? paragraphs(task.description) : undefined));
  const value = { ...task, ...edits };
  const set = (patch: Partial<Task>) => { if (canEdit) setEdits({ ...edits, ...patch }); };
  const dirty = Object.keys(edits).length > 0;
  const badDate = !!value.due_date && !toDate(value.due_date);

  const confirmDelete = () => Alert.alert('Delete this task?', 'Its comments are deleted too.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => void remove('tasks', task.id).then((ok) => { if (ok) router.back(); }) },
  ]);

  return (
    <Screen tools={<>
      <T size="display">{task.title}</T>
      <T size="caption" tone="muted">{project && project.name+' · '+project.key+'-'+ task.number}</T>
    </>}>
      <Card>
        <SectionTitle title="Requirements" />
        <T tone={task.description ? 'ink' : 'muted'}>{task.description || 'No description yet.'}</T>
      </Card>
      <Card>
      <SectionTitle title="Task details" action={canEdit ? editing ? 'Cancel' : 'Edit' : undefined}
        onPress={()=>{setEditing(!editing);setEdits({});}} />
      {!editing ? <>
        {!!task.blocked_reason && <T tone="danger">Blocked · {task.blocked_reason}</T>}
        <Fact label="Status" colors={statusColors[task.status]} value={statusLabel(task.status)} />
        <Fact label="Assigned to" value={task.assignee_id ? memberName(data,task.assignee_id) : 'Unassigned'} />
        <Fact label="Due date" value={task.due_date ? formatDate(task.due_date+'T12:00') : 'No due date'} />
        <Fact label="Priority" colors={priorityColors(c)[task.priority]} value={priorityLabel(task.priority)} />
      </> : <>
      <Input label="Title" value={value.title} editable={canEdit} onChangeText={(title) => set({ title })} />
      <Input label="Details" multiline value={value.description} editable={canEdit} onChangeText={(description) => set({ description })} />
      {qualityEnabled && value.status !== 'done' && <Input label="Blocked by (clear to unblock)" maxLength={500} value={value.blocked_reason ?? ''} onChangeText={reason => set({ blocked_reason: reason || null })} />}
      <Chips label="Status" value={value.status} onChange={(status) => set({ status })} options={STATUSES} />
      <Segmented label="Priority" value={value.priority} onChange={(priority) => set({ priority })} options={[...PRIORITIES].reverse().map((p) => ({ id: p, label: priorityLabel(p) }))} />
      <Input label="Due date (YYYY-MM-DD)" value={value.due_date ?? ''} editable={canEdit} keyboardType="numbers-and-punctuation" onChangeText={(due) => set({ due_date: due || null })} />
      {badDate && <T tone="danger" size="caption">Enter a date like 2026-12-31.</T>}
      {data.members.length > 0 && <Chips label="Assigned to" value={value.assignee_id ?? ''} onChange={(a) => set({ assignee_id: a || null })}
        options={[{ id: '', label: 'Unassigned' }, ...data.members.map((m) => ({ id: m.user_id, label: m.full_name }))]} />}
      {canEdit && <Button label={dirty ? 'Save changes' : 'Saved'} disabled={!dirty || !value.title.trim() || badDate} onPress={() => void update('tasks', task.id, edits).then((ok) => { if (ok) { setEdits({}); setEditing(false); } })} />}
      </>}
      </Card>
      <Card>
      <SectionTitle title="Linked work" />
      {project && <Row title={project.name} onPress={()=>router.push({pathname:'/tasks/overview',params:{project:project.id}})} />}
      <Row title="Project QA tickets" onPress={()=>router.push({pathname:'/tasks/list',params:{view:'tickets',project:task.project_id}})} />
      {(canEdit || page) && <Button label={page ? 'Open documentation' : 'Write documentation'} kind="quiet" onPress={write} />}
      {canEdit && <Button label="Turn into a ticket" kind="quiet" onPress={() => void update('tasks', task.id, { ...edits, type: 'bug' })} />}
      </Card>
      <Card><Comments taskId={task.id} /></Card>
      {canEdit && <Button label="Delete task" kind="danger" onPress={confirmDelete} />}
    </Screen>
  );
}
