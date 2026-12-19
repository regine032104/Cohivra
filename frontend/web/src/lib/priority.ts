import type { Priority, Task } from "@cohivra/shared";

export const priorityOrder: readonly Priority[] = ["urgent", "high", "medium", "low"];

type SortableTask = Pick<Task, "status" | "priority" | "completed_at" | "submitted_at" | "created_at">;

// Before completion tracking, the best available time is submission or, for imports, creation.
const completionTime = (task: SortableTask) => Date.parse(task.completed_at ?? task.submitted_at ?? task.created_at);

export function byTaskOrder(a: SortableTask, b: SortableTask) {
  if (a.status === "done" && b.status === "done") return completionTime(b) - completionTime(a);
  if (a.status === "done") return 1;
  if (b.status === "done") return -1;
  return priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority);
}
