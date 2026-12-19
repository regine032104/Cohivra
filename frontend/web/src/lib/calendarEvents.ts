import { isOverdue, isTicket, localDate, recentAnnouncements, statusLabel, type Snapshot } from "@cohivra/shared";

export const icons = { Meeting: "meetings", Task: "tasks", "QA ticket": "tickets", Project: "folder", Announcement: "announcement" } as const;
type Item = { title: string; href: string; type: keyof typeof icons; detail: string; late?: boolean };

export function groupByDay(data: Snapshot, today: string, kind: string) {
  const events = new Map<string, Item[]>();
  function add(day: string | null | undefined, item: Item) {
    if (!day || (kind && item.type !== kind)) return;
    const list = events.get(day) ?? [];
    list.push(item);
    events.set(day, list);
  }
  for (const m of data.meetings.filter(m => m.status !== "cancelled").sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
    const start = new Date(m.starts_at);
    add(localDate(start), { type: "Meeting", title: m.title, href: "/meetings/"+m.id,
      detail: start.toLocaleTimeString(undefined,{hour:"numeric", minute:"2-digit"}) });
  }
  for (const post of recentAnnouncements(data)) {
    if (!post.options?.event) continue;
    const when = new Date(post.options.event);
    add(localDate(when), { type: "Announcement", title: post.title, href: "/announcements?post=" + post.id,
      detail: [when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }), post.options.location].filter(Boolean).join(" · ") });
  }
  for (const t of data.tasks) {
    const ticket = isTicket(t);
    const late = isOverdue(t,today);
    add(t.due_date, { type: ticket ? "QA ticket" : "Task", title: t.title, href: (ticket ? "/tickets/" : "/tasks/")+t.id,
      late, detail: late ? "Overdue" : statusLabel(t.status) });
  }
  for (const p of data.projects) {
    add(p.due_date, { type:"Project", title:p.name, href:"/projects?view=overview&project="+p.id, detail:"Due date" });
  }
  return events;
}
