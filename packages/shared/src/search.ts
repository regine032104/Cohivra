import { isTicket } from './pages';
import type { Snapshot } from './types';

/** Shared title search. The clients supply their own navigation targets. */
export function searchWorkspace(data: Snapshot, query: string) {
  const term = query.trim().toLowerCase();
  return [
    ...data.projects.map(p => ({ id: p.id, title: p.name, label: 'Project' as const })),
    ...data.tasks.map(t => ({ id: t.id, title: t.title, label: isTicket(t) ? 'QA ticket' as const : 'Task' as const })),
    ...data.meetings.map(m => ({ id: m.id, title: m.title, label: 'Meeting' as const })),
    ...data.pages.filter(p => p.kind !== 'ticket').map(p => ({
      id: p.id, title: p.title, label: p.kind === 'mom' ? 'Meeting minutes' as const : 'Document' as const,
    })),
  ].filter(item => item.title.toLowerCase().includes(term)).slice(0, 12);
}

export type SearchResult = ReturnType<typeof searchWorkspace>[number];
