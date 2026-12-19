import { MemberAvatar } from "@/components/MemberAvatar";
import { Link } from "react-router-dom";
import { workSummary, dashboard, formatDateTime, isOverdue, isTicket, progress, type Project } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { HomeCreate } from "./HomeCreate";
import { PageHeader, PageTools, PageTransition } from "./ui";
import { Icon } from "./icons";
import { ArchiveProject } from "./ArchiveProject";
import { usePhone } from "@/lib/usePhone";
import { displayDeadline } from "@/lib/workspaceDefaults";

export function ProjectOverview({ project }: { project: Project }) {
  const phone = usePhone();
  const { data } = useWorkspace();
  const tasks = data.tasks.filter(t => t.project_id === project.id);
  const owners = new Set(tasks.map(t => t.assignee_id));
  const members = data.members.filter(m => owners.has(m.user_id));
  const percent = progress(tasks);
  const summary = workSummary(tasks);
  const upcoming = dashboard(data).upcoming.filter(m => m.project_id === project.id);
  const due = tasks.filter(t => t.status !== "done" && t.due_date).sort((a,b) => a.due_date!.localeCompare(b.due_date!));
  const query = "?project="+project.id;
  return <PageTransition>
    <PageTools>
      <PageHeader title={project.name} note={project.description?.trim() || project.key} back={project.archived_at ? {href:"/projects?archive=1",label:"Archive"} : {href:"/projects",label:"Projects"}}>
        {!!members.length && <div className="flex -space-x-1" role="group" aria-label="Task assignees">
          {members.slice(0, 4).map(m => <MemberAvatar key={m.id} userId={m.user_id} />)}
          {members.length > 4 && <span className="studio-avatar grid size-7 place-items-center rounded-full text-xs" title={members.slice(4).map(m => m.full_name).join(", ")}>+{members.length - 4}</span>}
        </div>}
        {project.archived_at && <ArchiveProject project={project} />}
        <HomeCreate projectId={project.id} />
      </PageHeader>
    </PageTools>
    <div className="studio-columns">
      <div className="grid min-w-0 gap-5">
        <section className="panel">
          <div className="panel-heading"><h2>Overall progress including QA</h2>{project.due_date && <time className="tag" dateTime={project.due_date}>Due {displayDeadline(project.due_date, data.userId)}</time>}</div>
          <div className="meter my-4"><span style={{width:percent+"%"}} /></div>
          <div className="flex justify-between text-sm"><span>{summary.label}</span><strong>{percent}%</strong></div>
          {summary.blocked.map(t => <Link key={t.id} className="block text-sm text-danger wrap-anywhere" to={(isTicket(t) ? "/tickets/" : "/tasks/")+t.id}>Blocked · {t.title} — {t.blocked_reason}</Link>)}
          <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-line pt-4">
            {!phone && <Link className="text-link" to={"/projects"+query+"&view=kanban"}>Kanban →</Link>}
            {!phone && <Link className="text-link" to={"/timeline"+query}>Timeline →</Link>}
            <Link className="text-link" to={"/reports"+query}>View report →</Link>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading"><h2>Task deadlines</h2><Link to={"/projects"+query}>All tasks →</Link></div>
          {due.slice(0,6).map(t => <Link key={t.id} className="studio-row" to={(isTicket(t) ? "/tickets/" : "/tasks/")+t.id}>
            <Icon name="clock" className="size-4 shrink-0" /><span className="flex-1 truncate">{t.title}</span>
            {t.due_date && <time dateTime={t.due_date} className={isOverdue(t) ? "text-sm text-danger" : "text-sm text-muted"}>{displayDeadline(t.due_date, data.userId)}</time>}
          </Link>)}
          {!due.length && <p className="text-sm text-muted">No open tasks with deadlines.</p>}
        </section>
      </div>
      <div className="grid min-w-0 gap-5">
        <section className="panel">
          <div className="panel-heading"><h2>Upcoming meetings</h2><Link to={"/meetings"+query}>All meetings →</Link></div>
          {upcoming.slice(0,4).map(m => <Link key={m.id} className="studio-row" to={"/meetings/"+m.id}>
            <span className="truncate">{m.title}<span className="block text-sm font-normal text-muted">{formatDateTime(m.starts_at)}</span></span>
          </Link>)}
          {!upcoming.length && <p className="text-sm text-muted">No scheduled meetings.</p>}
        </section>
        <nav className="panel" aria-labelledby="project-resources">
          <div className="panel-heading"><h2 id="project-resources">Project resources</h2></div>
          <Link className="studio-row" to={"/meetings"+query+"&view=documents"}><Icon name="documents" className="size-4 text-accent" />Project documents<Icon name="forward" className="ml-auto size-4" /></Link>
          <Link className="studio-row" to={"/meetings"+query+"&view=minutes"}><Icon name="meetings" className="size-4 text-accent" />Meeting minutes<Icon name="forward" className="ml-auto size-4" /></Link>
          <Link className="studio-row" to={"/tickets"+query}><Icon name="tickets" className="size-4 text-accent" />QA tickets<Icon name="forward" className="ml-auto size-4" /></Link>
        </nav>
      </div>
    </div>
  </PageTransition>;
}
