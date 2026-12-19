import { doesTask, formatDate, isTicket, isOverdue, localDate, memberName, PRIORITIES, initials, priorityLabel, space, statusLabel, STATUSES, type Task } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { useState } from 'react';
import { priorityColors, workColors } from "../lib/palette";
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { openTask } from '../lib/documents';
import { OptionSheet, Pill } from './Board';
import { Button, Row, IconTile, T, useColors } from './ui';

/** A task: tap the name to open it, or tap a colored label to change it in place. */
export function TaskRow({ task, showProject }: { task: Task; showProject?: boolean }) {
  const c = useColors();
  const { data, update, canEdit } = useWorkspace();
  const [picking, setPicking] = useState<'status' | 'priority' | null>(null);
  const statusColors = workColors(c);
  const person = data.members.find(m=>m.user_id === task.assignee_id);
  const photo = (person as {web_avatar?:string}|undefined)?.web_avatar;
  const name = person ? memberName(data,person.user_id) : "Unassigned";
  const late = isOverdue(task);
  const today = task.due_date === localDate(new Date());
  const about = [
    isTicket(task) && 'QA ticket',
    showProject && data.projects.find((p) => p.id === task.project_id)?.name,
  ].filter(Boolean).join(' · ');
  return (
    <View style={styles.line}>
      <Pressable accessibilityRole="button" onPress={() => openTask(task)}
        style={({ pressed }) => [styles.open, pressed && { backgroundColor: c.sunken }]}>
        <T bold style={{borderLeftWidth:3, borderColor:late ? c.danger : statusColors[task.status].edge, paddingLeft:10}}>{task.title}</T>
        {!!task.blocked_reason && <T size="caption" tone="danger">Blocked · {task.blocked_reason}</T>}
        {!!about && <T size="caption" tone="muted">{about}</T>}
        {!!task.due_date && <T size="caption" tone={late ? 'danger' : 'muted'} bold={late}>{late ? 'Overdue' : 'Due'} {today ? 'today' : formatDate(task.due_date+'T12:00')}</T>}
      </Pressable>
      <View style={styles.labels}>
        <View accessible accessibilityLabel={name} style={[styles.avatar,{backgroundColor:c.accentSoft}]}>
          {photo?.startsWith('data:image/') ? <Image source={{uri:photo}} style={StyleSheet.absoluteFill} /> :
            <T size="caption" bold tone="accent">{person ? initials(name) : '–'}</T>}
        </View>
        <Pill label={statusLabel(task.status)} colors={statusColors[task.status]} accessibilityLabel={`Status of ${task.title}: ${statusLabel(task.status)}`} onPress={canEdit ? () => setPicking('status') : undefined} />
        <Pill label={priorityLabel(task.priority)} colors={priorityColors(c)[task.priority]} accessibilityLabel={`Priority of ${task.title}: ${priorityLabel(task.priority)}`} onPress={canEdit ? () => setPicking('priority') : undefined} />
      </View>
      {picking === 'status' && <OptionSheet title="Status" onClose={() => setPicking(null)} options={STATUSES.map((s) => ({ ...s, colors: statusColors[s.id] }))}
        onPick={(status) => void update('tasks', task.id, { status })} />}
      {picking === 'priority' && <OptionSheet title="Priority" onClose={() => setPicking(null)} options={[...PRIORITIES].reverse().map((p) => ({ id: p, label: priorityLabel(p), colors: priorityColors(c)[p] }))}
        onPick={(priority) => void update('tasks', task.id, { priority })} />}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { paddingVertical: space.sm },
  open: { gap: 6, minHeight: 50, justifyContent: 'center', paddingHorizontal: space.md, paddingVertical: space.sm },
  labels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, paddingHorizontal: space.md, paddingVertical: space.xs },
  avatar: { width: 30, height: 30, borderRadius: 15, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
});

const steps = {
  backlog: ['Start','in_progress'], todo: ['Start','in_progress'], in_progress: ['Submit','in_review'],
  in_review: ['Mark done','done'], done: null,
} as const;

export function AttentionTask({ task }: {task: Task}) {
  const { data, update, canEdit } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const step = steps[task.status];
  const late = isOverdue(task);
  const ticket = isTicket(task);
  const label = ticket ? 'QA issue' : late ? 'Overdue' : 'Task';
  async function advance() {
    if (!step || busy) return;
    setBusy(true);
    try { await update('tasks', task.id, {status:step[1]}); } finally { setBusy(false); }
  }
  return <Row title={task.title} onPress={()=>openTask(task)} tone={late?'danger':'muted'}
    leading={<IconTile name={ticket?'ticket-outline':late?'alert-circle-outline':'checkbox-outline'} />}
    subtitle={[label,statusLabel(task.status),task.due_date ? formatDate(task.due_date+'T12:00') : 'No date'].join(' · ')}
    trailing={canEdit && step && doesTask(task,data.userId) && <View style={{paddingRight:10}}>
      <Button kind="quiet" label={step[0]} disabled={busy} onPress={()=>void advance()} />
    </View>} />;
}
