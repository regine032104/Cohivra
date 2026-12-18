import { useNavigate } from "react-router-dom";
import { doesTask, isTicket, type Task } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";

/**
 * Opens the page where a task's work is done: the full ticket for a ticket, otherwise the task's own document
 * (made the first time it is opened). Gives back false when there is nothing to open, so the caller can show the quick details instead.
 */
export function useOpenWork() {
  const { data, insert, canEdit } = useWorkspace();
  const navigate = useNavigate();
  return async (task: Task): Promise<boolean> => {
    if (isTicket(task)) {
      navigate(`/tickets/${task.id}`);
      return true;
    }
    // Only the person doing the task starts its document. Someone else sees the quick details until it exists.
    const page = data.pages.find((p) => p.task_id === task.id)
      ?? (canEdit && doesTask(task, data.userId) ? await insert("pages", { title: task.title, kind: "task", project_id: task.project_id, task_id: task.id, created_by: data.userId }) : null);
    if (!page) return false;
    navigate(`/documents/${page.id}`);
    return true;
  };
}
