import { byTaskOrder, isTicket, type Snapshot } from '@cohivra/shared';

export function visibleTickets(data: Pick<Snapshot, 'tasks' | 'pages'>, filters: {
  project: string; status: string; priority: string; query: string;
}) {
  const { project, status, priority } = filters;
  const search = filters.query.trim().toLowerCase();
  const notes = new Map(search ? data.pages.filter(p => p.kind === 'ticket').map(p => [p.task_id, p.excerpt]) : []);
  return data.tasks.filter(t =>
    isTicket(t) && (!project || t.project_id === project) && (!priority || t.priority === priority) &&
    (!status || (status === 'open' ? t.status !== 'done' : t.status === status)) &&
    (!search || `${t.title} ${t.description} ${notes.get(t.id) ?? ''}`.toLowerCase().includes(search))
  ).sort((a, b) => byTaskOrder(a, b) || b.created_at.localeCompare(a.created_at));
}
