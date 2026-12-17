import { BOARD_GROUPS, byPosition, formatDateTime, memberName, MOM_LABELS, momState, priorityLabel, statusLabel } from './domain';
import { htmlOf, type PageBody } from './richtext';
import { brand, palette, statusColors, type Scheme } from './tokens';
import type { Snapshot } from './types';

export interface ShareChoice { projects: string[]; meetings: string[]; pages?: string[] }

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const shareColors = (c: (typeof palette)[Scheme]) =>
  `--bg:${c.canvas};--card:${c.surface};--ink:${c.ink};--muted:${c.muted};--line:${c.line}`;

const STYLE = `:root{color-scheme:light dark;${shareColors(palette.light)}}
@media(prefers-color-scheme:dark){:root{${shareColors(palette.dark)}}}
@media screen{main>h1{background:${brand.charcoal};color:${brand.onCharcoal};padding:1rem 1.25rem;border-radius:16px;font-size:1.45rem;overflow-wrap:anywhere}}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 "Instrument Sans",system-ui,sans-serif}main{max-width:52rem;margin:auto;padding:2rem 1rem}
section{background:var(--card);border-radius:14px;padding:1.25rem;margin:1rem 0}h1{margin:0}h2{margin:0 0 .5rem;font-size:1.25rem}h3{margin:1.25rem 0 .35rem;font-size:1rem}
p{white-space:pre-wrap;margin:.25rem 0;overflow-wrap:anywhere}.muted{color:var(--muted)}.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse}
td,th{text-align:left;padding:.45rem .6rem;border-bottom:1px solid var(--line);vertical-align:top}.tag{display:inline-block;border-radius:6px;padding:.1rem .55rem;font-weight:600;white-space:nowrap}
img{max-width:100%}.page td,.page th{border:1px solid var(--line)}ul.checks{list-style:none;padding:0}ul.checks li{display:flex;gap:.5rem}
li{margin:.35rem 0;overflow-wrap:anywhere}`;

/**
 * A read-only copy of chosen work as one web page that anyone can open in a browser, without an account.
 */
export function sharePage(s: Snapshot, choice: ShareChoice, now = new Date(), bodies: Record<string, PageBody> = {}): string[] {
  const e = escapeHtml;
  const parts: string[] = [
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`,
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; media-src data:; img-src data:">`,
    `<title>${e(s.workspace.name)}</title><style>${STYLE}</style></head><body><main>`,
    `<h1>${e(s.workspace.name)}</h1><p class="muted">View-only copy made ${e(formatDateTime(now.toISOString()))}.</p>`,
  ];
  const text = (title: string, value: string) => (value.trim() ? `<h3>${title}</h3><p>${e(value.trim())}</p>` : '');
  const status = (id: keyof typeof statusColors) => `<span class="tag" style="background:${statusColors[id].bg};color:${statusColors[id].ink}">${statusLabel(id)}</span>`;

  for (const project of s.projects.filter((p) => choice.projects.includes(p.id))) {
    parts.push(`<section><h2>${e(project.name)}</h2>${project.description ? `<p class="muted">${e(project.description)}</p>` : ''}`);
    const tasks = s.tasks.filter((t) => t.project_id === project.id).sort(byPosition);
    for (const group of BOARD_GROUPS) {
      const items = tasks.filter((t) => group.statuses.includes(t.status));
      if (!items.length) continue;
      parts.push(`<h3>${group.title}</h3><div class="scroll"><table><tr><th>Task</th><th>Status</th><th>Priority</th><th>Due</th></tr>`);
      for (const t of items) parts.push(`<tr><td>${e(t.title)}${t.description ? `<p class="muted">${e(t.description)}</p>` : ''}${s.pages.filter((p) => p.task_id === t.id && bodies[p.id]).map((p) => `<div class="page">${htmlOf(bodies[p.id].doc)}</div>`).join('')}</td><td>${status(t.status)}</td><td>${priorityLabel(t.priority)}</td><td>${e(t.due_date ?? '')}</td></tr>`);
      parts.push('</table></div>');
    }
    if (!tasks.length) parts.push('<p class="muted">No tasks.</p>');
    parts.push('</section>');
  }

  for (const m of s.meetings.filter((x) => choice.meetings.includes(x.id)).sort((a, b) => b.starts_at.localeCompare(a.starts_at))) {
    const attendees = m.attendee_ids.map((id) => memberName(s, id)).join(', ');
    parts.push(`<section><h2>Minutes of meeting: ${e(m.title)}</h2><p class="muted">${e(formatDateTime(m.starts_at))} · ${m.duration_minutes} min${m.location ? ` · ${e(m.location)}` : ''} · ${MOM_LABELS[momState(m)]}</p>`);
    const written = ['mom', 'agenda'].flatMap((kind) => s.pages.filter((p) => p.meeting_id === m.id && p.kind === kind && bodies[p.id]));
    const hasMom = written.some((p) => p.kind === 'mom');
    parts.push(attendees ? `<p>Attendees: ${e(attendees)}</p>` : '');
    if (!hasMom) parts.push(text('Agenda', m.agenda), text('Discussion', m.minutes), text('Decisions', m.decisions));
    for (const p of written) parts.push(`<div class="page">${htmlOf(bodies[p.id].doc)}</div>`);
    const actions = s.tasks.filter((t) => t.meeting_id === m.id);
    if (actions.length) parts.push(`<h3>Action items</h3><ul>${actions.map((t) => `<li>${status(t.status)} ${e(t.title)}${t.due_date ? ` (due ${e(t.due_date)})` : ''}</li>`).join('')}</ul>`);
    parts.push('</section>');
  }

  for (const page of s.pages.filter((p) => choice.pages?.includes(p.id) && bodies[p.id])) {
    parts.push(`<section class="page"><p class="muted">${e(page.title)}</p>${htmlOf(bodies[page.id].doc)}</section>`);
  }

  parts.push('</main></body></html>');
  return parts;
}
