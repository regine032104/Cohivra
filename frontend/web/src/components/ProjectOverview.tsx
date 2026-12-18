import { MemberAvatar } from "@/components/MemberAvatar";
import { Link } from "react-router-dom";
import { useState } from "react";
import { dashboard, formatDateTime, isOverdue, isTicket, progress, type Project } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { NewMeeting, NewTask } from "./CreationForms";
import { PageHeader, PageTransition } from "./ui";
import { Icon } from "./icons";
import { ArchiveProject } from "./ArchiveProject";

export function ProjectOverview({ project }: { project: Project }) {
  const { data, canEdit } = useWorkspace();
  const [form, setForm] = useState<"task" | "meeting" | null>(null);
  const tasks = data.tasks.filter(t => t.project_id === project.id);
  const owners = new Set(tasks.map(t => t.assignee_id));
  const percent = progress(tasks);
  const upcoming = dashboard(data).upcoming.filter(m => m.project_id === project.id);
  const due = tasks.filter(t => t.status !== "done" && t.due_date).sort((a,b) => a.due_date!.localeCompare(b.due_date!));
  const query = "?project="+project.id;
  return <PageTransition>
    <div className="grid gap-5">
      <PageHeader title={project.name} note={project.description || project.key} back={project.archived_at ? {href:"/projects?archive=1",label:"Archive"} : {href:"/projects",label:"Projects"}}>
          <ArchiveProject project={project} />
          {canEdit && <>
            <button className="btn-primary" onClick={() => setForm("task")}>+ New task</button>
            <button className="btn-quiet" onClick={() => setForm("meeting")}>+ New meeting</button>
          </>}
          <div className="flex -space-x-1">{data.members.filter(m => owners.has(m.user_id)).map(m => <MemberAvatar key={m.id} userId={m.user_id} />)}</div>
      </PageHeader>
      <div className="studio-columns">
        <div className="grid min-w-0 gap-5">
          <section className="panel">
            <div className="panel-heading"><h2>Project progress</h2>{project.due_date && <span className="tag">Due {project.due_date}</span>}</div>
            <div className="meter my-4"><span style={{width:percent+"%"}} /></div>
            <div className="flex justify-between text-sm"><span>{tasks.filter(t => t.status === "done").length} of {tasks.length} tasks complete</span><strong>{percent}%</strong></div>
            <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-line pt-4 text-sm font-bold">
              <Link to={"/projects"+query+"&view=kanban"}>Kanban →</Link>
              <Link to={"/projects"+query+"&view=timeline"}>Timeline →</Link>
              <Link to={"/reports"+query}>View report →</Link>
            </div>
          </section>
          <section className="panel">
            <div className="panel-heading"><h2>Deadlines</h2><Link to={"/projects"+query}>All tasks →</Link></div>
            {due.slice(0,6).map(t => <Link key={t.id} className="studio-row" to={(isTicket(t) ? "/tickets/" : "/tasks/")+t.id}>
              <Icon name="clock" className="size-4 shrink-0" /><span className="flex-1 truncate">{t.title}</span>
              <span className={isOverdue(t) ? "text-sm text-danger" : "text-sm text-muted"}>{t.due_date}</span>
            </Link>)}
            {!due.length && <p className="text-sm text-muted">No open tasks with deadlines.</p>}
          </section>
        </div>
        <div className="grid min-w-0 gap-5">
          <section className="panel">
            <div className="panel-heading"><h2>Upcoming</h2><Link to={"/meetings"+query}>Meetings →</Link></div>
            {upcoming.slice(0,4).map(m => <Link key={m.id} className="studio-row" to={"/meetings/"+m.id}>

              <span className="truncate">{m.title}<span className="block text-sm font-normal text-muted">{formatDateTime(m.starts_at)}</span></span>
            </Link>)}
            {!upcoming.length && <p className="text-sm text-muted">No scheduled meetings.</p>}
          </section>
          <nav className="panel grid gap-4 text-sm font-bold">
            <Link to={"/meetings"+query+"&view=documents"}>Project documents →</Link>
            <Link to={"/meetings"+query+"&view=minutes"}>Meeting minutes →</Link>
            <Link to={"/tickets"+query}>QA tickets →</Link>
          </nav>
        </div>
      </div>
    </div>
    {form === "task" && <NewTask projectId={project.id} assigneeId="" onClose={() => setForm(null)} />}
    {form === "meeting" && <NewMeeting projectId={project.id} onClose={() => setForm(null)} />}
  </PageTransition>;
}
