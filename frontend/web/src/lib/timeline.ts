import type { Task } from "@cohivra/shared";
import { toLocalInput } from "./dates";

// Use integer calendar days for the axis. An instant is converted to the same
// local date as TaskPanel before measuring it against a date-only deadline.
const DAY = 86_400_000;
export const dayNumber = (date: string) => Date.parse(date + "T00:00:00Z") / DAY;
export const dayString = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const monday = (day: number) => day - (new Date(day * DAY).getUTCDay() + 6) % 7;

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
