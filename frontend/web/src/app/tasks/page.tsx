import { HomeCreate } from "@/components/HomeCreate";
import { archivedProjects } from "@/lib/projectArchive";
import { byTaskOrder } from "@/lib/priority";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { usePhone } from "@/lib/usePhone";
import { Icon } from "@/components/icons";
import { NewTask } from "@/components/CreationForms";
import { useState } from "react";
import { isOverdue, localDate, type Task } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { TaskCard } from "@/components/PhoneTasks";
import { Empty, Filter, PageHeader, PageTools, PageTransition, Segmented } from "@/components/ui";

type View = "mine" | "overdue" | "all" | "done";
const byDue = (a: Task, b: Task) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");

/** Every task as simple cards with a quick button for the next step. Works on a phone and on a computer. */
export default function Tasks() {
  const { data, canEdit } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const phone = usePhone();
  const [params, setParams] = useSearchParams();
  const requested = params.get("view");
  const view: View = requested === "overdue" || requested === "all" || requested === "done" ? requested : "mine";
  function change(key: "project" | "view", value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const today = localDate();
  const archived = archivedProjects(data);
  const projects = data.projects.filter(p => !archived.has(p.id));
  const first = projects[0];
  const project = projects.find(p => p.id === params.get("project"));
  const projectIds = new Set(projects.map(p => p.id));
  const all = data.tasks.filter((t) => project ? t.project_id === project.id : phone ? projectIds.has(t.project_id) : !archived.has(t.project_id));
  const open = all.filter((t) => t.status !== "done");
  const scoped = requested === "overdue" || requested === "done" || requested === "mine";
  const shown = (phone && !scoped ? all : view === "mine" ? open.filter((t) => t.assignee_id === data.userId || (!t.assignee_id && data.members.length <= 1))
    : view === "overdue" ? open.filter((t) => isOverdue(t, today))
    : view === "done" ? all.filter((t) => t.status === "done")
    : open).sort((a, b) => byTaskOrder(a, b) || byDue(a, b));
  const overdue = shown.filter(t => isOverdue(t, today)).length;
  return (
    <PageTransition>
      <PageTools>
        <PageHeader title="Tasks" note={phone ? undefined : `Review assignments and update their status.${overdue ? ` ${overdue} overdue.` : ""}`}>
          {phone && <HomeCreate projectId={project?.id} />}
          {!phone && canEdit && !first && <Link to="/projects" className="btn-primary">Go to projects</Link>}
        </PageHeader>
        {phone && projects.length > 1 && <Filter label="Project" value={project?.id ?? ""} onChange={id => change("project", id)}
            options={[{ id: "", label: "All projects" }, ...projects.map(p => ({ id: p.id, label: p.name }))]} />}
        {phone && scoped && <button className="text-link" onClick={() => change("view", "")}>Show all tasks</button>}
        {creating && first && <NewTask projectId={first.id} assigneeId={view === "mine" ? data.userId : ""} onClose={() => setCreating(false)} onCreated={id => navigate("/tasks/"+id)} />}
        {!phone && <div className="task-view-tools mb-4 flex items-center gap-2">
          <Segmented label="Show" value={view} onChange={v => change("view", v)} options={[{ id: "mine", label: "Mine" }, { id: "overdue", label: "Overdue" }, { id: "all", label: "All open" }, { id: "done", label: "Done" }]} />
          {canEdit && first && <button className="btn-primary shrink-0" onClick={() => setCreating(true)}><Icon name="plus" className="size-4" />New task</button>}
        </div>}
      </PageTools>
      {shown.length ? <ul className="group-list mx-auto max-w-3xl">{shown.map((t) => <TaskCard key={t.id} task={t} today={today} />)}</ul>
        : <Empty icon="done">{!first ? (canEdit && !phone ? "Create a project to start adding tasks." : "No active projects.") : view === "overdue" ? "Nothing is overdue." : view === "done" ? "No finished tasks yet." : "No tasks here yet."}</Empty>}
    </PageTransition>
  );
}
