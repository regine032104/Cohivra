import { workColors, priorityColors } from '../../../../lib/palette';
import { SEVERITIES, formatDate, images, loadBody, newBody, paragraphs, PRIORITIES, priorityLabel, memberName, statusLabel, STATUSES, ticketBody, type Task } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Attachments } from '../../../../components/Attachments';
import { Comments } from '../../../../components/Comments';
import { Filter } from '../../../../components/Filters';
import { Button, Card, Chips, Empty, Fact, useColors, SectionTitle, Input, Screen, Segmented, T } from '../../../../components/ui';
import { toDate } from '../../../../lib/dates';
import { useDocument } from '../../../../lib/documents';

export default function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useWorkspace();
  const ticket = data.tasks.find((t) => t.id === id);
  return ticket ? <Detail key={ticket.id} ticket={ticket} /> : <Screen><Empty icon="help">This ticket no longer exists.</Empty></Screen>;
}

// Read live values until typing starts. A refresh must not replace a draft or
// allow an old draft to silently overwrite a newer value from another device.
function useTicketText(ticket: Task, field: 'title' | 'blocked_reason' | 'due_date') {
  const { update, fail } = useWorkspace();
  const current = ticket[field] ?? '';
  const [draft, setDraft] = useState<{ base: string; text: string }>();
  return {
    value: draft?.text ?? current,
    onChangeText: (text: string) => setDraft(previous => ({ base: previous?.base ?? current, text })),
    onEndEditing: async () => {
      if (!draft) return;
      const next = draft.text.trim();
      if (next !== current && !(field === 'title' && !next)) {
        if (field === 'due_date' && next && !toDate(next)) return;
        if (draft.base !== current) {
          fail(new Error('This field changed on another device. Review the latest value and try again.'));
        } else if (!(await update('tasks', ticket.id, { [field]: next || null }))) return;
      }
      setDraft(previous => previous === draft ? undefined : previous);
    },
  };
}

function Detail({ ticket }: { ticket: Task }) {
  const { data, store, update, remove, fail, canEdit, qualityEnabled } = useWorkspace();
  const { open } = useDocument();
  const [editing, setEditing] = useState(false);
  const title = useTicketText(ticket, 'title');
  const blocker = useTicketText(ticket, 'blocked_reason');
  const [moving, setMoving] = useState(false);
  const due = useTicketText(ticket, 'due_date');
  const [pictures, setPictures] = useState(0);
  const page = data.pages.find((p) => p.task_id === ticket.id && p.kind === 'ticket');
  const c = useColors(), statusColors = workColors(c);
  const project = data.projects.find((p) => p.id === ticket.project_id);
  const set = (patch: Partial<Task>) => { if (canEdit) void update('tasks', ticket.id, patch); };
  const seed = () => (ticket.description.trim() ? newBody(paragraphs(ticket.description)) : ticketBody());

  useEffect(() => { if (page) void loadBody(store, page.id).then((b) => setPictures(images(b.doc).length), fail); }, [page, store, fail]);

  const details = () => void open(page, { title: ticket.title, kind: 'ticket', project_id: ticket.project_id, task_id: ticket.id }, seed);
  async function move(projectId: string) {
    if (projectId === ticket.project_id) return;
    setMoving(true);
    await update('tasks', ticket.id, { project_id: projectId });
    setMoving(false);
  }
  const confirmDelete = () => Alert.alert('Delete this ticket?', 'Its details and comments are deleted too. Attached files stay in Documents.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => void remove('tasks', ticket.id).then((ok) => { if (ok) router.back(); }) },
  ]);

  return (
    <Screen tools={<><T size="display">{ticket.title}</T><T size="caption" tone="muted">{project && project.name+' · '+project.key+'-'+ ticket.number}</T></>}>
      <Card>
        <SectionTitle title="Issue and requested fix" />
        <T tone={page?.excerpt ? 'ink' : 'muted'}>{page?.excerpt || ticket.description || 'Nothing written yet.'}</T>
        {!!pictures && <T tone="muted" size="caption">{pictures} {pictures === 1 ? 'screenshot' : 'screenshots'}</T>}
      <Button label={canEdit ? 'Write details and add screenshots' : 'Read details'} onPress={details} />
      <T tone="muted" size="caption">To download the ticket, open the details and tap the ··· button.</T>
      </Card>
      <Card>
      <SectionTitle title="Ticket details" action={canEdit ? editing ? 'Done' : 'Edit' : undefined} onPress={()=>setEditing(!editing)} />
      {!editing ? <>
        {!!ticket.blocked_reason && <T tone="danger">Blocked · {ticket.blocked_reason}</T>}
        <Fact label="Status" colors={statusColors[ticket.status]} value={statusLabel(ticket.status)} />
        <Fact label="Assigned to" value={ticket.assignee_id ? memberName(data,ticket.assignee_id) : 'Unassigned'} />
        {!!ticket.severity && <Fact label="Severity" value={ticket.severity} />}
        {!!ticket.retested_by && <Fact label="Retested by" value={memberName(data,ticket.retested_by)} />}
        <Fact label="Priority" colors={priorityColors(c)[ticket.priority]} value={priorityLabel(ticket.priority)} />
        <Fact label="Created on" value={formatDate(ticket.created_at)} />
        <Fact label="Due date" value={ticket.due_date ? formatDate(ticket.due_date+'T12:00') : 'No due date'} />
      </> : <>
      <Input label="Title" editable={canEdit} {...title} />
      <T tone="muted" size="caption">Project</T>
      {canEdit && !moving && data.projects.length ? (
        <Filter plain label="Project" value={ticket.project_id} onChange={(id) => void move(id)} options={data.projects.map((p) => ({ id: p.id, label: p.name }))} />
      ) : <T>{project?.name ?? 'Project unavailable'}</T>}
      {qualityEnabled && ticket.status !== 'done' && <Input label="Blocked by (clear to unblock)" maxLength={500} {...blocker} />}
      <Chips label="Status" value={ticket.status} onChange={(status) => set({ status })} options={STATUSES} />
      {qualityEnabled && <Chips label="Severity" value={ticket.severity ?? ''} onChange={value => set({ severity:value || null })}
        options={[{id:'' as const,label:'Unset'}, ...SEVERITIES.map(id => ({id,label:id}))]} />}
      <Segmented label="Priority" value={ticket.priority} onChange={(priority) => set({ priority })} options={[...PRIORITIES].reverse().map((p) => ({ id: p, label: priorityLabel(p) }))} />
      {data.members.length > 0 && <Chips label="Assigned to" value={ticket.assignee_id ?? ''} onChange={(a) => set({ assignee_id: a || null })}
        options={[{ id: '', label: 'Unassigned' }, ...data.members.map((m) => ({ id: m.user_id, label: m.full_name }))]} />}
      <T tone="muted">Created on {formatDate(ticket.created_at)}</T>
      <Input label="Due date (YYYY-MM-DD)" editable={canEdit} keyboardType="numbers-and-punctuation" {...due} />
      {!!due.value && !toDate(due.value) && <T tone="danger" size="caption">Enter a date like 2026-12-31.</T>}
      </>}
      </Card>
      <Attachments home={{ project_id: ticket.project_id, task_id: ticket.id }} />
      <Card><Comments taskId={ticket.id} /></Card>
      {canEdit && <Button label="Delete ticket" kind="danger" onPress={confirmDelete} />}
    </Screen>
  );
}
