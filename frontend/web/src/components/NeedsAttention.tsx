import { Icon } from "./icons";
import { PriorityTag } from "./ui";
import { TaskStep } from "./PhoneTasks";
import { Link } from "react-router-dom";
import { type attention, isOverdue, isTicket, localDate, memberName, statusLabel, type Task } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";

export function NeedsAttention({ items, phone }: { phone?: boolean; items: ReturnType<typeof attention> }) {
  const { data } = useWorkspace();
  const { timeline, meetings, issues, today } = items;
  const day = (date: string) => date === today ? "Today" : new Date(date+"T00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
  const project = (id: string | null) => data.projects.find(p => p.id === id)?.name;
  function row(t: Task) {
    const overdue = isOverdue(t,today);
    return <li key={t.id}>
      <Link className="attention-row" to={(isTicket(t) ? "/tickets/" : "/tasks/")+t.id}>
        <span className={overdue ? "text-danger" : "text-muted"}><Icon name={isTicket(t) ? "tickets" : overdue ? "alert" : "tasks"} />{isTicket(t) ? "QA issue" : overdue ? "Overdue" : "Task"}</span>
        <span>{t.title} {t.priority === "urgent" && <PriorityTag priority={t.priority} />}</span>
        <span>{project(t.project_id)}</span>
        <span>{t.assignee_id ? memberName(data,t.assignee_id) : "Unassigned"}</span>
        <span>{statusLabel(t.status)}</span>
        <span className={overdue ? "text-danger" : ""}>{overdue && isTicket(t) && "Overdue · "}{t.due_date ? day(t.due_date) : "No date"}</span>
      </Link>
      {phone && <TaskStep task={t} />}
    </li>;
  }
  return <section aria-labelledby="attention-title" className="attention-section">
    <div className="panel-heading"><h2 id="attention-title">Needs attention</h2>{phone ? <Link to="/meetings?view=minutes">Meeting minutes</Link> : <Link to="/calendar">View calendar</Link>}</div>
    {!items.shown.size && !meetings.length ? <p className="attention-empty"><Icon name="done" />No deadlines, scheduled meetings or open QA issues.</p> :
    <ul className="attention-list">
      {timeline.map(item => {
        if ("task" in item) return row(item.task);
        const m = item.meeting;
        const start = new Date(m.starts_at);
        return <li key={m.id} className="relative">
          <Link className="attention-row" to={"/meetings/"+m.id}>
            <span className="text-muted"><Icon name="meetings" />Meeting</span><span>{m.title}</span><span>{project(m.project_id)}</span>
            <span>{m.duration_minutes} min</span><span>{day(localDate(start))}</span>
            <span>{start.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})}</span>
          </Link>
          {m.video_link && /^https?:\/\//i.test(m.video_link) && <a href={m.video_link} target="_blank" rel="noopener noreferrer" className="text-link block px-3 pb-2">Join meeting ↗</a>}
        </li>;
      })}
    </ul>}
    <div className="attention-links">
      <Link className="text-link" to={phone ? "/tasks?view=overdue" : "/projects?project=all&due=overdue"}>All overdue ({items.open.filter(t => isOverdue(t,today)).length})</Link>
      <Link className="text-link" to="/meetings">Meetings ({meetings.length} upcoming)</Link>
      {!phone && <Link className="text-link" to="/tickets?status=open">Open QA ({issues.length})</Link>}
    </div>
  </section>;
}
