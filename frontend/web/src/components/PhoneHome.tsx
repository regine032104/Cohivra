import { archivedProjects } from "@/lib/projectArchive";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { attention, doesTask, isOverdue, localDate, progress, type Task } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { SampleData } from "./SampleData";
import { HomeCreate } from "./HomeCreate";
import { HomeInvite } from "./HomeInvite";
import { NeedsAttention } from "./NeedsAttention";
import { NotificationItem, useNotifications } from "./Notifications";
import { TaskCard } from "./PhoneTasks";
import { DashboardHeader } from "./DashboardHeader";
import { PageTransition, SectionTitle } from "./ui";

const WEEK = 7;
const byDue = (a: Task, b: Task) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");

/** The phone's Home: what needs doing now, then what is coming. Planning in detail stays on the computer. */
export function PhoneHome() {
  const { data } = useWorkspace();
  const { items: notifications, unread } = useNotifications();
  // The time is kept in state and refreshed every minute, so "today" and the meeting list stay right on a phone left open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  const today = localDate(new Date(now));
  const weekEnd = localDate(new Date(now + WEEK * 86_400_000));
  const items = attention(data,new Date(now),archivedProjects(data));
  const archived = items.archived;
  const live = items.open.filter(t => !items.shown.has(t.id) && t.status !== "backlog" && doesTask(t,data.userId));
  const overdue = live.filter((t) => isOverdue(t, today)).sort(byDue);
  const dueToday = live.filter((t) => t.due_date === today).sort(byDue);
  const soon = live.filter((t) => t.due_date && t.due_date > today && t.due_date <= weekEnd).sort(byDue);
  const active = data.projects.filter((p) => !archived.has(p.id));
  const latest = (notifications ?? []).filter((n) => !n.read_at).slice(0, 3);

  return (
    <PageTransition>
      <DashboardHeader now={new Date(now)}><HomeInvite /><HomeCreate /></DashboardHeader>
      {!data.projects.length && <div className="mb-4"><SampleData compact /></div>}

      <NeedsAttention phone items={items} />
      {overdue.length > 0 && (
        <section aria-label="Overdue" className="mb-7">
          <SectionTitle>Other overdue tasks</SectionTitle>
          <ul className="group-list">{overdue.map((t) => <TaskCard key={t.id} task={t} today={today} />)}</ul>
        </section>
      )}

      {dueToday.length > 0 && <section className="mb-6">
        <SectionTitle>Also due today</SectionTitle>
        <ul className="group-list">{dueToday.map(t => <TaskCard key={t.id} task={t} today={today} />)}</ul>
      </section>}

      {soon.length > 0 && (
        <section aria-label="Upcoming deadlines" className="mb-7">
          <SectionTitle action={<Link className="text-accent hover:underline" to="/tasks">All tasks</Link>}>Coming up this week</SectionTitle>
          <ul className="group-list">{soon.slice(0, 5).map((t) => <TaskCard key={t.id} task={t} today={today} />)}</ul>
        </section>
      )}

      {latest.length > 0 && (
        <section aria-label="New notifications" className="mb-7">
          <SectionTitle action={<Link className="text-accent hover:underline" to="/notifications">{unread > latest.length ? `All ${unread} unread` : "See all"}</Link>}>New for you</SectionTitle>
          <ul className="group-list">{latest.map((n) => <NotificationItem key={n.id} n={n} />)}</ul>
        </section>
      )}

      {!!active.length && (
        <section aria-label="Project progress" className="mb-7">
          <SectionTitle action={<Link className="text-accent hover:underline" to="/projects">Projects</Link>}>Project progress</SectionTitle>
          <ul className="group-list">
            {active.map((p) => {
              const mine = data.tasks.filter((t) => t.project_id === p.id);
              const value = progress(mine);
              const late = mine.filter((t) => isOverdue(t, today)).length;
              return (
                <li key={p.id}>
                  <Link to={`/projects?project=${p.id}`} className="row flex-col items-stretch! gap-1.5!">
                    <span className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
                      <span className="min-w-0 wrap-anywhere font-medium">{p.name}</span>
                      <span className="tabular shrink-0 text-[0.8125rem] text-muted">{late > 0 && <span className="mr-2 font-semibold text-danger">{late} overdue</span>}{value}%</span>
                    </span>
                    <span role="progressbar" aria-label={`${p.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="block h-2 overflow-hidden rounded-full bg-sunken">
                      <span className="bar-fill block h-full bg-accent" style={{ scale: `${value / 100} 1` }} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

    </PageTransition>
  );
}
