import { isTicket, type CohivraStore, type DocumentFile, type Snapshot, type Task } from "@cohivra/shared";
import { toLocalInput } from "./dates";
import { personalDocumentItems } from "./personalDocuments";

// Use integer calendar days for the axis. An instant is converted to the same
// local date as TaskPanel before measuring it against a date-only deadline.
const DAY = 86_400_000;
export const dayNumber = (date: string) => Date.parse(date + "T00:00:00Z") / DAY;
export const dayString = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const monday = (day: number) => day - (new Date(day * DAY).getUTCDay() + 6) % 7;

export const categories = ["System", "Documents", "Tickets", "Meetings"] as const;
type Category = typeof categories[number];

// A generated task document is not evidence of documentation work. Use the
// record's origin first, then the title for ordinary tasks and imported work.
export function taskCategory(task: Pick<Task, "type" | "meeting_id" | "title">): Category {
  if (isTicket(task)) return "Tickets";
  if (task.meeting_id) return "Meetings";
  const title = task.title.replace(/_/g, " ");
  const prefix = title.match(/^\s*(?:\[(\w+)\]|(\w+):)/);
  if (prefix) {
    const category = categories.find(name => name.toLowerCase() === (prefix[1] || prefix[2]).toLowerCase());
    if (category) return category;
  }
  if (/\b(meetings?|agenda|minutes of (the )?meeting|stand[ -]?ups?|team sync|retrospective)\b/i.test(title)) return "Meetings";
  if (/\b(tickets?|qa issues?|bug reports?)\b/i.test(title)) return "Tickets";
  if (/\b(docs?|documents?|documentation|readme|manuals?|user guides?|release notes|proposals?|specifications?|changelog)\b/i.test(title)) return "Documents";
  return "System";
}

export type TimelineEvent = {
  category: "Documents" | "Meetings";
  id: string;
  title: string;
  projectId: string | null;
  date: string;
  action: "Starts" | "Created" | "Added";
} & ({ href: string } | { file: DocumentFile });

export function timelineEvents(data: Snapshot, mode: CohivraStore["mode"], projectId?: string) {
  const active = new Set(data.projects.filter(p => !p.archived_at).map(p => p.id));
  const included = (id: string | null) => projectId ? id === projectId : !id || active.has(id);
  const events: TimelineEvent[] = [];
  for (const meeting of data.meetings) {
    if (meeting.status === "cancelled" || !included(meeting.project_id)) continue;
    events.push({
      category: "Meetings", id: "meeting-" + meeting.id, title: meeting.title, projectId: meeting.project_id,
      action: "Starts", date: toLocalInput(meeting.starts_at).slice(0, 10), href: "/meetings/" + meeting.id,
    });
  }
  const { pages, documents } = personalDocumentItems(data, mode);
  for (const page of pages) {
    if (!page.project_id || !included(page.project_id)) continue;
    events.push({
      category: "Documents", id: "page-" + page.id, title: page.title, projectId: page.project_id,
      action: "Created", date: toLocalInput(page.created_at).slice(0, 10), href: "/documents/" + page.id,
    });
  }
  for (const file of documents) {
    if (file.task_id || file.meeting_id || !file.project_id || !included(file.project_id)) continue;
    events.push({
      category: "Documents", id: "file-" + file.id, title: file.name, projectId: file.project_id,
      action: "Added", date: toLocalInput(file.created_at).slice(0, 10), file,
    });
  }
  return events.filter(event => event.date);
}

type Dates = Pick<Task, "start_at" | "due_date">;
export function schedule(task: Dates) {
  const start = toLocalInput(task.start_at).slice(0, 10);
  const due = task.due_date;
  if (!start && !due) return null;
  // Show a reversed legacy range at its deadline, never as a negative bar.
  const range = !!(start && due && start <= due);
  const first = dayNumber(range ? start : due || start);
  const last = due ? dayNumber(due) : first;
  return { first, last, range };
}

export function shiftDates(task: Dates, days: number) {
  const patch: Partial<Dates> = {};
  if (task.due_date) patch.due_date = dayString(dayNumber(task.due_date) + days);
  if (task.start_at) {
    const start = new Date(task.start_at);
    start.setDate(start.getDate() + days);
    patch.start_at = start.toISOString();
  }
  return patch;
}

// Pack non-overlapping items on the same line, allowing for their labels.
export function pack<T extends { left: number; width: number }>(items: T[]) {
  const ends: number[] = [];
  const placed = [...items].sort((a, b) => a.left - b.left).map(item => {
    let row = ends.findIndex(end => end + 8 <= item.left);
    if (row < 0) row = ends.length;
    ends[row] = item.left + item.width;
    return { ...item, row };
  });
  return { placed, rows: ends.length };
}
