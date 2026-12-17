"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icons";
import { NewTask } from "@/components/CreationForms";
import { useState } from "react";
import { archivedProjects, isOverdue, localDate, type Task } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { TaskCard } from "@/components/PhoneTasks";
import { Empty, PageHeader, PageTools, PageTransition, Segmented } from "@/components/ui";

type View = "mine" | "overdue" | "all" | "done";
const byDue = (a: Task, b: Task) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");

/** Every task as simple cards with a quick button for the next step. Works on a phone and on a computer. */
export default function Tasks() {
  const { data, canEdit } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  const [view, setView] = useState<View>("mine");
  const today = localDate();
  const archived = archivedProjects(data);
  const first = data.projects.find(p => !archived.has(p.id));
  const all = data.tasks.filter((t) => !archived.has(t.project_id));
  const open = all.filter((t) => t.status !== "done");
  const shown = (view === "mine" ? open.filter((t) => t.assignee_id === data.userId || (!t.assignee_id && data.members.length <= 1))
    : view === "overdue" ? open.filter((t) => isOverdue(t, today))
    : view === "done" ? all.filter((t) => t.status === "done")
    : open).sort(byDue);
  const overdue = shown.filter(t => isOverdue(t, today)).length;
  return (
    <PageTransition>
      <PageTools>
        <PageHeader title="Tasks" note={`Review assignments and update their status.${overdue ? ` ${overdue} overdue.` : ""}`}>
          {canEdit && !first && <Link href="/projects" className="btn-primary">Go to projects</Link>}
          {canEdit && first && <button className="btn-primary" onClick={() => setCreating(true)}><Icon name="plus" className="size-4" />New task</button>}
        </PageHeader>
        {creating && first && <NewTask projectId={first.id} status="todo" priority="medium" assigneeId={view === "mine" ? data.userId : ""} onClose={() => setCreating(false)} onCreated={id => router.push("/tasks/"+id)} />}
        <div className="mb-4 flex overflow-x-auto">
          <Segmented label="Show" value={view} onChange={setView} options={[{ id: "mine", label: "Mine" }, { id: "overdue", label: "Overdue" }, { id: "all", label: "All open" }, { id: "done", label: "Done" }]} />
        </div>
      </PageTools>
      {shown.length ? <ul className="group-list mx-auto max-w-3xl">{shown.map((t) => <TaskCard key={t.id} task={t} today={today} />)}</ul>
        : <Empty icon="done">{!first ? (canEdit ? "Create a project to start adding tasks." : "No active projects.") : view === "overdue" ? "Nothing is overdue." : view === "done" ? "No finished tasks yet." : "No tasks here yet."}</Empty>}
    </PageTransition>
  );
}
