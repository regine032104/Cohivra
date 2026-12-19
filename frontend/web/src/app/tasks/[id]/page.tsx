import { Link, useParams, useNavigate } from "react-router-dom";
import { useEffect, useState, type ReactNode } from "react";
import { doesTask, formatWhen, isTicket, localDate, memberName, statusLabel, submissionResult, type Task } from "@cohivra/shared";
import { statusColors } from "@/lib/workColors";
import { useWorkspace } from "@cohivra/shared/react";
import { Comments } from "@/components/Comments";
import { Icon } from "@/components/icons";
import { nextStep } from "@/components/PhoneTasks";
import { TaskPanel } from "@/components/TaskPanel";
import { Empty, PageHeader, PageTools, PageTransition, PriorityTag } from "@/components/ui";
import { useOpenWork } from "@/components/useOpenWork";
import { dueLabel } from "@/lib/dates";

/** One address for a task, whatever device opens it. Notifications link here. */
export default function TaskPage() {
  const { id = "" } = useParams<"id">();
  const { data } = useWorkspace();
  const navigate = useNavigate();
  const task = data.tasks.find((t) => t.id === id);
  // Tickets have their own full page.
  useEffect(() => { if (task && isTicket(task)) navigate(`/tickets/${task.id}`, { replace: true }); }, [task, navigate]);
  return (
    <PageTransition>
      {task ? (isTicket(task) ? null : <Detail key={task.id} task={task} />)
        : <Empty icon="tasks">This task is no longer available to you. It may have been deleted, or you may no longer have access to it. <Link className="font-semibold text-accent underline" to="/tasks">Back to tasks</Link></Empty>}
    </PageTransition>
  );
}

function Detail({ task }: { task: Task }) {
  const { data, update, canEdit } = useWorkspace();
  const openWork = useOpenWork();
  const hasDoc = data.pages.some(p => p.task_id === task.id);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const project = data.projects.find((p) => p.id === task.project_id);
  const meeting = data.meetings.find(m => m.id === task.meeting_id);
  const step = nextStep(task);
  const can = canEdit && doesTask(task, data.userId);
  const result = submissionResult(task, data.workspace.time_zone);
  const due = task.status === "done" ? null : dueLabel(task, localDate());
  const zone = data.workspace.time_zone;
  async function advance() {
    if (!step) return;
    setBusy(true);
    await update("tasks", task.id, { status: step.status });
    setBusy(false);
  }
  return (
    <>
      <PageTools>
        <PageHeader title={task.title} note={[project?.name, project && project.key+"-"+task.number].filter(Boolean).join(" · ")}
          back={{ href: "/projects?project="+task.project_id, label: "Tasks" }}>
          {can && step && <button type="button" className="btn-primary" disabled={busy} onClick={() => void advance()}>{step.label} →</button>}
        </PageHeader>
      </PageTools>
      {result && <p role="status" className={`mb-4 rounded-xl px-4 py-3 text-sm ${result.late ? "bg-danger-soft text-danger" : "bg-signal-soft text-signal"}`}>
        <span className="block font-semibold">{result.title}</span>{result.detail}
      </p>}
      <div className="studio-columns">
        <div className="grid min-w-0 gap-5">
          <section className="panel">
            <div className="panel-heading"><h2>Requirements</h2></div>
            {task.blocked_reason && <p className="mb-3 text-danger wrap-anywhere">Blocked · {task.blocked_reason}</p>}
            <p className="mb-5 whitespace-pre-wrap text-[.9375rem] text-muted">{task.description || "No description yet."}</p>
            {(hasDoc || can) && <button type="button" className="btn-quiet" onClick={() => void openWork(task)}>
              <Icon name="documents" className="size-4" />{hasDoc ? "Open documentation" : "Create documentation"}
            </button>}
          </section>

        </div>
        <div className="grid min-w-0 gap-5 min-[929px]:col-start-2 min-[929px]:row-span-2 min-[929px]:row-start-1">
          <section className="panel">
            <div className="panel-heading"><h2>Task details</h2>
              <button type="button" className="text-sm font-bold" onClick={() => setEditing(true)}>{canEdit ? "Edit" : "View"}</button>
            </div>
            <dl className="group-list divide-y divide-line">
              <Fact label="Status"><span className="tag" style={{color:statusColors[task.status].ink, background:statusColors[task.status].bg}}>{statusLabel(task.status)}</span></Fact>
              <Fact label="Assigned to">{task.assignee_id ? memberName(data, task.assignee_id) : "Unassigned"}</Fact>
              {task.start_at && <Fact label="Starts">{formatWhen(Date.parse(task.start_at), zone ?? undefined)}</Fact>}
              <Fact label="Due date">{task.due_date ? <>{task.due_date}{due && <span className={due.tone}> · {due.text}</span>}</> : "No due date"}</Fact>
              <Fact label="Priority"><PriorityTag priority={task.priority} /></Fact>
            </dl>
          </section>
          <section className="panel">
            <div className="panel-heading"><h2>Linked work</h2></div>
            {project && <Link className="studio-row" to={"/projects?view=overview&project="+project.id}><Icon name="folder"/>{project.name} →</Link>}
            {meeting && <Link className="studio-row" to={"/meetings/"+meeting.id}><Icon name="meetings"/>{meeting.title} →</Link>}
            <Link className="studio-row" to={"/tickets?project="+task.project_id}><Icon name="tickets"/>Project QA tickets →</Link>
          </section>
        </div>
        <div className="panel min-[929px]:col-start-1 min-[929px]:row-start-2"><Comments taskId={task.id} /></div>
      </div>
      {editing && <TaskPanel taskId={task.id} onClose={() => setEditing(false)} />}
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex min-h-12 items-center justify-between gap-4 px-4 py-2 text-[0.9375rem]"><dt className="text-muted">{label}</dt><dd className="min-w-0 text-right font-medium">{children}</dd></div>;
}
