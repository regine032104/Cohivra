import { archivedProjects, dashboard, isOverdue, localDate } from './domain';
import { isTicket } from './pages';
import type { Snapshot } from './types';

/** One partition of the live workspace. Tickets already exist in tasks. */
export function attention(data: Snapshot, now: Date) {
  const archived = archivedProjects(data);
  const today = localDate(now);
  const { next: pending, upcoming } = dashboard(data, now);
  const open = pending.filter(t => !archived.has(t.project_id));
  const tasks = open.filter(t => !isTicket(t));
  const late = tasks.filter(t => isOverdue(t, today));
  const next = tasks.filter(t => t.due_date && t.due_date >= today);
  // Keep the earliest due date first within each priority group.
  const issues = open.filter(isTicket).sort((a, b) =>
    Number(isOverdue(b, today)) - Number(isOverdue(a, today)) ||
    Number(b.priority === 'urgent') - Number(a.priority === 'urgent'));
  const meetings = upcoming.filter(m => !m.project_id || !archived.has(m.project_id));
  // Preserve space for each kind of work, then order the short list by local day.
  // Meetings have a start time. A deadline without a time is due at the end of its day.
  const tasksShown = [...late.slice(0, 2), ...next.slice(0, 2), ...issues.slice(0, 2)];
  const shown = new Set(tasksShown.map(t => t.id));
  const timeline = [
    ...tasksShown.map(task => ({ task, day: task.due_date ?? '9999-12-31', time: Infinity })),
    ...meetings.slice(0, 2).map(meeting => ({
      meeting, day: localDate(new Date(meeting.starts_at)), time: Date.parse(meeting.starts_at),
    })),
  ].sort((a, b) => a.day.localeCompare(b.day) || a.time - b.time);
  return { archived, today, open, late, next, issues, meetings, shown, timeline };
}
