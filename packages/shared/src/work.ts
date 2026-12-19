import type { Project, Snapshot, Task } from './types';
import { isTicket } from './pages';

export function canArchive(data: Pick<Snapshot, "members" | "userId">) {
  return data.members.some(m => m.user_id === data.userId && m.role === "owner");
}

export function activeProjects(data: Pick<Snapshot, "projects">, selected?: string): Project[] {
  return data.projects.filter(p => !p.archived_at || p.id === selected);
}

/** Phone summaries and search only include work linked to a visible, active project. */
export function activeProjectWork(data: Snapshot) {
  const projects = activeProjects(data);
  const ids = new Set(projects.map(p => p.id));
  const linked = (record: { project_id: string | null }) => !!record.project_id && ids.has(record.project_id);
  return {
    ...data, projects,
    tasks: data.tasks.filter(linked),
    meetings: data.meetings.filter(linked),
    pages: data.pages.filter(p => p.kind === "mom" && linked(p)),
  };
}

/** Summaries use the same set of visible records as the list. */
export function ticketSummary(items: readonly Pick<Task, 'status' | 'priority'>[]) {
  const open = items.filter(t => t.status !== 'done');
  const urgent = open.filter(t => t.priority === 'urgent').length;
  return { total: items.length, open: open.length, urgent };
}

export function ticketSummaryText(items: readonly Task[]) {
  const { total, open, urgent } = ticketSummary(items);
  return total + (total === 1 ? ' ticket' : ' tickets') + ' · ' + open + ' open · ' + urgent + ' open urgent';
}

export function workSummary(items: readonly Task[]) {
  const delivery = items.filter(t => !isTicket(t));
  const done = delivery.filter(t => t.status === 'done').length;
  const openQA = ticketSummary(items.filter(isTicket)).open;
  const blocked = items.filter(t => t.status !== 'done' && t.blocked_reason);
  return { done, total: delivery.length, openQA, blocked,
    label: done + '/' + delivery.length + ' tasks complete · ' + openQA + ' open QA' };
}

export const QA_TEMPLATE = ['Steps to reproduce', 'Expected result', 'Actual result', 'Environment and build']
  .map(title => title + '\n').join('\n');

export const SEVERITIES = ['Critical', 'Major', 'Minor', 'Cosmetic'] as const;
export function needsRetest(task: Task, patch: Partial<Task>) {
  const next = { ...task, ...patch };
  return task.status !== 'done' && next.status === 'done' && isTicket(next) &&
    (next.severity === 'Critical' || next.severity === 'Major' || next.priority === 'high' || next.priority === 'urgent');
}

export const syncLabel = {
  local: 'Saved on this device', saving: 'Saving…', refreshing: 'Refreshing…',
  stale: 'Sync interrupted', cloud: 'Workspace synced',
};
