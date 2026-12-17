"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { attention, progress, statusLabel } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { DashboardHeader } from "@/components/DashboardHeader";
import { NeedsAttention } from "@/components/NeedsAttention";
import { PhoneHome } from "@/components/PhoneHome";
import { SampleData } from "@/components/SampleData";
import { PageTransition } from "@/components/ui";
import { usePhone } from "@/lib/usePhone";

export default function Home() {
  return usePhone() ? <PhoneHome /> : <DesktopHome />;
}

function DesktopHome() {
  const { data } = useWorkspace();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const items = attention(data,now);
  const mine = items.open.filter(t => t.assignee_id === data.userId && !items.shown.has(t.id));
  const active = data.projects.filter(p => !items.archived.has(p.id));
  return <PageTransition>
    <DashboardHeader now={now} />
    {!data.projects.length && <SampleData compact />}
    <NeedsAttention items={items} />
    <div className="studio-columns dashboard-columns">
      <section>
        <div className="panel-heading"><h2>Other tasks assigned to me</h2><Link href={"/projects?project=all&status=open&person="+data.userId}>My tasks</Link></div>
        {mine.slice(0,5).map(t => <Link key={t.id} className="studio-row" href={(items.issues.includes(t) ? "/tickets/" : "/tasks/")+t.id}>
          <span className="flex-1">{t.title}</span><span className="text-muted text-xs">{statusLabel(t.status)}</span>
          <span className="text-muted text-xs">{t.due_date ?? "No date"}</span></Link>)}
        {!mine.length && <p className="text-sm text-muted">No other open assignments.</p>}
      </section>
      <section>
        <div className="panel-heading"><h2>Projects</h2><Link href="/projects">All projects ({active.length})</Link></div>
        {active.slice(0, 4).map(project => {
          const percent = progress(data.tasks.filter(t => t.project_id === project.id));
          return <Link key={project.id} className="studio-row" href={"/projects?view=overview&project="+project.id}>
            <span className="flex-1">{project.name}</span>
            <span className="meter w-1/4"><span style={{width:percent+"%"}} /></span>
            <span className="tabular text-xs text-muted">{percent}%</span>
          </Link>;
        })}
        <div className="project-shortcuts">
          <Link className="text-link" href="/projects?project=all&status=in_review">{items.open.filter(t => t.status === "in_review").length} in review</Link>
          <Link className="text-link" href="/projects?project=all&view=kanban">Kanban board</Link>
        </div>
      </section>
    </div>
  </PageTransition>;
}
