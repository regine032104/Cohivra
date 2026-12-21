
import { archivedProjects } from "@/lib/projectArchive";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { workSummary, attention, isOverdue, isTicket, localDate, progress, statusLabel, type Project, type Task } from "@cohivra/shared";
import { projectColors } from "@/lib/workColors";
import { useWorkspace } from "@cohivra/shared/react";
import { CALENDAR_WEEK, calendarDays } from "@/lib/calendar";
import { groupByDay } from "@/lib/calendarEvents";
import { useCalendarFocus } from "@/lib/useCalendarFocus";
import { Icon } from "./icons";
import { HomeCreate } from "./HomeCreate";
import { HomeInvite } from "./HomeInvite";
import { AnnouncementPreview } from "./AnnouncementPreview";
import { NeedsAttention } from "./NeedsAttention";
import { dayNumber } from "@/lib/timeline";
import { PageTransition } from "./ui";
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

  return {project, label: workSummary(tasks).label, percent: progress(tasks), status};
}
type Summary = ReturnType<typeof summary>;

function ProjectStatus({status}: {status: Summary["status"]}) {
  const tone = projectColors[status];
  return <span className="overview-tag" style={{backgroundColor: tone.bg, color: tone.ink}}>{status}</span>;
}

function ProjectSummary({rows}: {rows: Summary[]}) {
  return <section className="overview-projects">
    <div className="overview-heading"><h2>Projects</h2><Link to="/projects">View all ↗</Link></div>
    {rows.length ? <div className="overview-panel">
      {rows.slice(0,4).map(({project,status,percent,label}) =>
        <Link className="overview-project" key={project.id} to={projectUrl(project)}>
          <span className="overview-icon"><Icon name="folder" /></span>
          <span className="overview-name">{project.name}<small>{label}</small></span>
          <span className="overview-meter" title="All work including QA"><span><i style={{width:percent+"%"}} /></span>{percent}%</span>
          <ProjectStatus status={status} /><Icon name="forward" />
        </Link>)}
    </div> : <p className="overview-empty">No active projects yet.</p>}
  </section>;
}

function Deadlines({rows,today,select}: {rows: Summary[];today:string;select:(date:string)=>void}) {
  const deadlines = rows.map(row => row.project).filter(p => p.due_date && p.due_date >= today)
    .sort((a,b) => a.due_date!.localeCompare(b.due_date!)).slice(0,4);
  if (!deadlines.length) return null;
  return <section>
    <div className="overview-heading"><h2>Upcoming deadlines</h2></div>
    {deadlines.map(project => {
      const day = project.due_date!;
      const days = dayNumber(day) - dayNumber(today);
      return <button className="overview-deadline" key={project.id} onClick={() => select(day)}>
        <time dateTime={day}><small>{dateOf(day).toLocaleDateString("en-US",{month:"short"})}</small>{dateOf(day).getDate()}</time>
        <span className="overview-name">{project.name}<small>Project deadline</small></span>
        <span>{days === 0 ? "Today" : days === 1 ? "Tomorrow" : "In " + days + " days"}</span>
        <Icon name="forward" />
      </button>;
    })}
  </section>;
}

function DashboardCalendar({day,today,choose}: {day:string;today:string;choose:(date:string)=>void}) {
  const {data} = useWorkspace();
  const [period,setPeriod] = useState<Period>("Monthly");
  const events = groupByDay(data, today, "");
  const focusDay = useCalendarFocus(day, choose);
  const focused = dateOf(day);
  const start = move(day, "Daily", -focused.getDay());
  const week = Array.from({length: 7}, (_, i) => move(start, "Daily", i));
  const heading = period === "Monthly" ? focused.toLocaleDateString("en-US", {month:"long",year:"numeric"})
    : period === "Weekly" ? short(start) + " – " + short(week[6]) : short(day);
  const days = period === "Monthly" ? calendarDays(focused).filter(d => d.getMonth() === focused.getMonth()).map(localDate) : week;
  const agenda = (period === "Weekly" ? week : [day]).flatMap(d => (events.get(d) ?? []).map(event => ({...event, date:d})));
  return <section className="overview-side">
    <div className="overview-heading">
      <h2><Link to="/calendar">Calendar</Link></h2>
      <button type="button" onClick={() => choose("")}>Today</button>
    </div>
    <div className="overview-panel overview-calendar">
      <div className="overview-month">
        <Link to="/calendar" aria-live="polite">{heading}</Link>
        <select aria-label="Calendar view" value={period} onChange={e => setPeriod(e.target.value as Period)}>
          <option>Daily</option><option>Weekly</option><option>Monthly</option>
        </select>
        <button type="button" aria-label="Previous period" onClick={() => choose(move(day, period, -1))}><Icon name="back" /></button>
        <button type="button" aria-label="Next period" onClick={() => choose(move(day, period, 1))}><Icon name="forward" /></button>
      </div>
      <div className="overview-days">
        {CALENDAR_WEEK.map(w => <span key={w.full}>{w.short}</span>)}
        {days.map((d,index) => {
          const entries = events.get(d) ?? [];
          return <button type="button" key={d} aria-current={today === d ? "date" : undefined}
            style={index === 0 ? {gridColumnStart:dateOf(d).getDay()+1} : undefined}
            {...focusDay(d)}
            aria-pressed={d === day} aria-label={short(d) + ", " + entries.length + (entries.length === 1 ? " event" : " events")}
            onClick={() => choose(d)}>
            {dateOf(d).getDate()}{!!entries.length && <i data-late={entries.some(e => e.late) || undefined} />}
          </button>;
        })}
      </div>
      <div className="overview-agenda" aria-live="polite">
        <strong>{period === "Weekly" ? "Week of " + short(start) : (day === today ? "Today · " : "") + short(day)}</strong>
        {agenda.map(event => <Link to={event.href} key={event.href}><span>{event.title}</span>
          <small>{period === "Weekly" && short(event.date)+" · "}{event.type} · {event.detail}</small></Link>)}
        {!agenda.length && <p className="overview-empty">No deadlines or meetings scheduled.</p>}
      </div>
    </div>
  </section>;
}

export function WorkspaceDashboard() {
  const {data} = useWorkspace();
  const [now,setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const items = attention(data,now,archivedProjects(data));
  const {today} = items;
  const open = items.open.filter(t => !isTicket(t));
  const [date, setDate] = useState("");
  const me = data.members.find(m => m.user_id === data.userId);
  const name = me?.full_name.trim().split(/\s+/)[0];
  const rows = data.projects.filter(p => !items.archived.has(p.id)).map(p => summary(p,data.tasks.filter(t => t.project_id === p.id),today));
  const overdue = open.filter(t => isOverdue(t,today)).length;
  const brief = [
    open.length && <Link key="tasks" to="/projects?project=all&status=open">{open.length} active {open.length === 1 ? "task" : "tasks"}</Link>,
    overdue && <Link key="late" to="/projects?project=all&due=overdue">{overdue} overdue</Link>,
    items.issues.length && <Link key="qa" to="/tickets?status=open">{items.issues.length} open QA {items.issues.length === 1 ? "ticket" : "tickets"}</Link>,
    items.meetings.length && <Link key="meet" to="/meetings">{items.meetings.length} upcoming {items.meetings.length === 1 ? "meeting" : "meetings"}</Link>,
  ].filter(Boolean);
  const mine = open.filter(t => t.assignee_id === data.userId && !items.shown.has(t.id));
  return <PageTransition>
    <div className="overview">
      <header className="overview-header">
        <div>
          <time dateTime={today}>{dateOf(today).toLocaleDateString("en-US",{dateStyle:"full"})}</time>
          <h1>Welcome back{name && name !== "Me" && <>, <span>{name}</span></>}</h1>
          <div className="overview-brief">{brief.length ? brief : <><Icon name="done" />No overdue tasks or open QA tickets.</>}</div>
        </div>
        <div className="overview-actions">
          <HomeInvite /><HomeCreate />
        </div>
      </header>
      <div className="overview-layout">
        <div className="overview-main">
          <AnnouncementPreview />
          {!!items.timeline.length && <NeedsAttention items={items} />}
          <ProjectSummary rows={rows} />
          <Deadlines rows={rows} today={today} select={setDate} />
          {!!mine.length && <section><h2>Other assignments</h2>
            {mine.slice(0,5).map(t => <Link key={t.id} className="studio-row" to={(isTicket(t)?"/tickets/":"/tasks/")+t.id}>{t.title}<small className="ml-auto">{statusLabel(t.status)}</small></Link>)}
          </section>}
        </div>
        <DashboardCalendar day={date || today} today={today} choose={setDate} />
      </div>
    </div>
  </PageTransition>;
}
