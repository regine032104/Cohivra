
import { archivedProjects } from "@/lib/projectArchive";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState, type ReactNode } from "react";
import { attention, isOverdue, isTicket, localDate, progress, statusLabel, type Project, type Task } from "@cohivra/shared";
import { projectColors } from "@/lib/workColors";
import { useWorkspace } from "@cohivra/shared/react";
import { CALENDAR_WEEK, calendarDays } from "@/lib/calendar";
import { groupByDay } from "@/lib/calendarEvents";
import { useCalendarFocus } from "@/lib/useCalendarFocus";
import { Icon, type IconName } from "./icons";
import { HomeCreate } from "./HomeCreate";
import { HomeInvite } from "./HomeInvite";
import { NeedsAttention } from "./NeedsAttention";
import { NewMeeting, NewProject } from "./CreationForms";
import { SampleData } from "./SampleData";
import { PageTransition, PriorityTag } from "./ui";
import "./overview.css";

const dateOf = (day: string) => new Date(day + "T12:00");
const short = (day: string) => dateOf(day).toLocaleDateString("en-US", {month:"short", day:"numeric"});
const projectUrl = (p: Project) => "/projects?view=overview&project=" + p.id;
type Period = "Daily" | "Weekly" | "Monthly";
function move(day: string, period: Period, amount: number) {
  const d = dateOf(day);
  if (period === "Monthly") d.setMonth(d.getMonth() + amount, 1);
  else d.setDate(d.getDate() + amount * (period === "Weekly" ? 7 : 1));
  return localDate(d);
}

function summary(project: Project, tasks: Task[], today: string) {
  const open = tasks.filter(t => t.status !== "done");
  const overdue = open.filter(t => isOverdue(t, today)).length;
  const done = tasks.length - open.length;
  const status: keyof typeof projectColors = !open.length && done ? "Completed" : overdue ? "At Risk" :
    open.some(t => t.status === "in_review") ? "In Review" :
    done || open.some(t => t.status === "in_progress") ? "In Progress" : "To Do";
  const priority = (["urgent", "high", "medium", "low"] as const).find(p => open.some(t => t.priority === p));
  const due = project.due_date ?? tasks.flatMap(t => t.due_date ? [t.due_date] : []).sort().at(-1);
  return {project, done, total: tasks.length, percent: progress(tasks), status, priority, due};
}
type Summary = ReturnType<typeof summary>;

function ProjectStatus({status}: {status: Summary["status"]}) {
  const tone = projectColors[status];
  return <span className="overview-tag" style={{backgroundColor: tone.bg, color: tone.ink}}>{status}</span>;
}

function Meter({percent}: {percent: number}) {
  return <div className="overview-meter"><div><span style={{width:percent+"%"}} /></div><span className="meter-label">{percent}%</span></div>;
}
function Heading({title, note, children}: {title: string; note: string; children?: ReactNode}) {
  return <div className="overview-heading"><div><h2>{title}</h2><p>{note}</p></div>{children}</div>;
}
function Stat({icon, value, title, href}: {icon: IconName; value: number; title: string; href: string}) {
  return <Link to={href}><span><Icon name={icon} />{value.toLocaleString()}</span>{title}</Link>;
}

function ProjectSummary({rows, add}: {rows: Summary[]; add: ReactNode}) {
  return <section className="overview-panel overview-projects">
    <Heading title="Projects" note="Your active projects overview">{add}</Heading>
    {rows.length ? <div className="overview-table-wrap"><table aria-label="Active projects">
      <thead><tr><th>Project Name</th><th>Status</th><th>Progress</th><th>Priority</th><th>Deadline</th><th>Actions</th></tr></thead>
      <tbody>{rows.slice(0,4).map(({project, status, percent, priority, due, total, done}) =>
        <tr key={project.id}>
          <td><Link to={projectUrl(project)}>{project.name}</Link><p>{done} of {total} tasks complete</p></td>
          <td><ProjectStatus status={status} /></td>
          <td><Meter percent={percent}/></td>
          <td title="Highest open task priority">{priority ? <PriorityTag priority={priority} /> : "—"}</td>
          <td>{due ? <span className="overview-due" title={project.due_date ? "Project deadline" : "Last task due"}><Icon name="calendar" />{short(due)}</span> : "—"}</td>
          <td><Link to={projectUrl(project)} aria-label={"View " + project.name}>View <Icon name="forward" /></Link></td>
        </tr>)}</tbody>
    </table></div> : <p className="overview-empty">No active projects yet.</p>}
    {rows.length > 4 && <Link className="text-link" to="/projects">View all {rows.length} projects →</Link>}
  </section>;
}

function DashboardCalendar({day, today, period, choose, add}: {
  day: string; today: string; period: Period; choose: (date: string, period: Period) => void; add: ReactNode;
}) {
  const {data} = useWorkspace();
  const events = groupByDay(data, today, "");
  const focusDay = useCalendarFocus(day, d => choose(d, period));
  const focused = dateOf(day);
  const start = move(day, "Daily", -focused.getDay());
  const week = Array.from({length: 7}, (_, i) => move(start, "Daily", i));
  const heading = period === "Monthly" ? focused.toLocaleDateString("en-US", {month:"long",year:"numeric"})
    : period === "Weekly" ? short(start) + " – " + short(week[6]) : focused.toLocaleDateString("en-US", {weekday:"short", month:"short", day:"numeric"});
  const days = period === "Monthly" ? calendarDays(focused).map(localDate) : week;
  const agenda = (period === "Daily" ? [day] : week).flatMap(d => (events.get(d) ?? []).map(event => ({...event, date:d})));
  return <section>
    <Heading title="Calendar" note="View tasks and project deadlines">{add}</Heading>
    <div className="overview-panel overview-calendar">
      <div className="overview-month">
        <Link to="/calendar" aria-live="polite">{heading}</Link>
        <div role="group" aria-label="Calendar view" className="overview-period">
          <button type="button" onClick={() => choose("", "Daily")}>Today</button>
          {(["Daily","Weekly","Monthly"] as const).map(p => <button key={p} type="button" aria-pressed={p===period} onClick={() => choose(day,p)}>{p}</button>)}
        </div>
        <button type="button" aria-label="Previous period" onClick={() => choose(move(day, period, -1), period)}><Icon name="back" /></button>
        <button type="button" aria-label="Next period" onClick={() => choose(move(day, period, 1), period)}><Icon name="forward" /></button>
      </div>
      <div className="overview-days">
        {CALENDAR_WEEK.map(w => <span key={w.full}>{w.short}</span>)}
        {days.map(d => {
          const entries = events.get(d) ?? [];
          return <button type="button" key={d} aria-current={today === d ? "date" : undefined}
            data-outside={period === "Monthly" && d.slice(0,7) !== day.slice(0,7) || undefined}
            {...focusDay(d)}
            aria-pressed={d === day} aria-label={short(d) + ", " + entries.length + (entries.length === 1 ? " event" : " events")}
            title={entries.map(e => e.title).join("\n") || "View day"}
            onClick={() => choose(d, "Daily")}>
            {d.slice(-2)}{!!entries.length && <i data-late={entries.some(e => e.late) || undefined} />}
          </button>;
        })}
      </div>
      {period !== "Monthly" && <div className="overview-agenda">
        {agenda.map(event => <Link to={event.href} key={event.href}><span>{event.title}</span>
          <small>{short(event.date)} · {event.detail}</small></Link>)}
        {!agenda.length && <p className="overview-empty">No events scheduled.</p>}
        <button className="text-link" onClick={() => choose(day,"Monthly")}>Back to month</button>
      </div>}
    </div>
  </section>;
}

export function WorkspaceDashboard() {
  const {data, canEdit} = useWorkspace();
  const navigate = useNavigate();
  const [now,setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const items = attention(data,now,archivedProjects(data));
  const {today, open} = items;
  const [date, setDate] = useState("");
  const [period,setPeriod] = useState<Period>("Monthly");
  const day = date || today;
  const choose = (d: string, p: Period) => {setDate(d); setPeriod(p);};
  const [form,setForm] = useState<"meeting"|"project"|null>(null);
  const close = () => setForm(null);
  const me = data.members.find(m => m.user_id === data.userId);
  const name = me?.full_name.trim().split(/\s+/)[0];
  const rows = data.projects.filter(p => !items.archived.has(p.id)).map(p => summary(p,data.tasks.filter(t => t.project_id === p.id),today));
  const create = (kind: NonNullable<typeof form>, title: string) => canEdit && <button className="btn-primary" onClick={() => setForm(kind)}><Icon name="plus" />{title}</button>;
  const mine = open.filter(t => t.assignee_id === data.userId && !items.shown.has(t.id));
  return <PageTransition>
    <div className="overview">
      <header className="overview-header">
        <div><h1>Welcome back{name && name !== "Me" ? ", " + name : ""} <span aria-hidden="true">👋</span></h1>
          <p>Here’s a quick overview of your workspace today.</p></div>
        <div className="overview-actions">
          <HomeInvite /><HomeCreate />
        </div>
      </header>
      {!data.projects.length && <SampleData compact />}
      <div className="overview-layout">
        <div className="overview-main">
          <div className="overview-stats">
            <Stat icon="folder" title="Active Projects" value={rows.length} href="/projects" />
            <Stat icon="tasks" title="Active Tasks" value={open.length} href="/projects?project=all&status=open" />
            <Stat icon="alert" title="Overdue Tasks" value={open.filter(t=>isOverdue(t,today)).length} href="/projects?project=all&due=overdue" />
            <Stat icon="team" title="Team Members" value={data.members.length} href="/team" />
          </div>
          <ProjectSummary rows={rows} add={create("project","New Project")} />
          <NeedsAttention items={items} />
        </div>
        <div className="overview-side">
          <DashboardCalendar day={day} today={today} period={period} choose={choose} add={create("meeting","Add Event")} />
          {!!mine.length && <section className="overview-panel"><Heading title="Other assignments" note="Your remaining open tasks" />
            {mine.slice(0,5).map(t => <Link key={t.id} className="studio-row" to={(isTicket(t)?"/tickets/":"/tasks/")+t.id}>{t.title}<small className="ml-auto">{statusLabel(t.status)}</small></Link>)}
          </section>}
        </div>
      </div>
    </div>
    {form === "project" && <NewProject onClose={close} onCreated={id=>navigate("/projects?view=overview&project="+id)} />}
    {form === "meeting" && <NewMeeting projectId="" date={day} onClose={close} />}
  </PageTransition>;
}
