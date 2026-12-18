"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { isOverdue, isTicket, STATUSES } from "@cohivra/shared";
import { statusColors } from "@/lib/workColors";
import { useWorkspace } from "@cohivra/shared/react";
import { Filter, PageHeader, PageTools, PageTransition } from "@/components/ui";
import { Metrics } from "@/components/Metrics";
import { downloadSharePage } from "@/lib/share";

export default function Reports() {
  return <Suspense><ProjectReport /></Suspense>;
}

function ProjectReport() {
  const { data, store, fail } = useWorkspace();
  const params = useSearchParams();
  const [selected, select] = useState(params.get("project"));
  const [busy, setBusy] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const project = data.projects.find(p => p.id === selected) ?? data.projects[0];
  if (!project) return <>
    <PageTools><PageHeader title="Reports" note="Track progress, check outstanding issues and prepare a handoff." /></PageTools>
    <div className="panel">Create a project to see its report. <Link href="/projects" className="font-bold">Go to projects →</Link></div>
  </>;
  const tasks = data.tasks.filter(t => t.project_id === project.id);
  const done = tasks.filter(t => t.status === "done").length;
  const tickets = tasks.filter(isTicket);
  const resolved = tickets.filter(t => t.status === "done").length;
  const meetings = data.meetings.filter(m => m.project_id === project.id && m.status !== "cancelled");
  const pages = data.pages.filter(p => !p.meeting_id && !p.task_id && p.project_id === project.id);
  const minutes = meetings.filter(m => data.pages.some(p => p.kind === "mom" && p.meeting_id === m.id)).length;
  const maxCount = Math.max(1, ...STATUSES.map(s => tasks.filter(t => t.status === s.id).length));
  const ready = done > 0 && done === tasks.length;
  const query = "?project=" + project.id;
  async function download() {
    setBusy(true);
    try {
      await downloadSharePage(data, store, {
        projects:[project.id], meetings:meetings.map(m => m.id), pages:pages.map(p => p.id),
      }, project.name);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  return <PageTransition>
    <PageTools><PageHeader title={handoff ? "Project handoff" : "Reports"} note={project.name}>
      <Filter label="Project" value={project.id} options={data.projects.map(p => ({id:p.id,label:p.name}))} onChange={select} />
      <button className="btn-quiet" onClick={() => window.print()}>Print / Save PDF</button>
    </PageHeader></PageTools>
    <div className="print-area grid gap-5">
      <h2 className="hidden text-2xl font-bold print:block">{project.name} · Project report</h2>
      {handoff && <h2>{ready ? "Work complete" : "Review outstanding work"}</h2>}
      <Metrics items={[
        {label:"Tasks complete",value:done+" / "+tasks.length,note:"Including QA tickets",href:"/projects"+query},
        {label:"QA resolved",value:resolved+" / "+tickets.length,note:tickets.length-resolved+" still open",href:"/tickets"+query},
        {label:"Meetings",value:meetings.length,note:minutes+" with minutes",href:"/meetings"+query},
        {label:"Overdue",value:tasks.filter(t => isOverdue(t)).length,note:"Past their due date",href:"/projects"+query+"&due=overdue"},
      ]}/>
      <div className="studio-columns">
        <section className="panel">
          <div className="panel-heading"><h2>Tasks by status</h2></div>
          <div className="flex h-52 items-end gap-2 border-b border-line">
            {STATUSES.map(s => {
              const n = tasks.filter(t => t.status === s.id).length;
              return <div className="flex h-full flex-1 flex-col justify-end text-center" key={s.id}>
                <b>{n}</b><div className="mt-2 rounded-t-lg" style={{height: (n / maxCount * 80)+"%",backgroundColor:statusColors[s.id].ink}} />
              </div>;
            })}
          </div>
          <div className="mt-2 flex gap-2 text-center text-xs text-muted">{STATUSES.map(s => <span key={s.id} className="flex-1">{s.label}</span>)}</div>
        </section>
        <section className="panel">
          <div className="panel-heading"><h2>Project records</h2></div>
          <Link className="studio-row" href={"/meetings"+query+"&view=minutes"}>Meeting minutes <span className="tag ml-auto">{minutes}</span></Link>
          <Link className="studio-row" href={"/meetings"+query+"&view=documents"}>Standalone documents <span className="tag ml-auto">{pages.length}</span></Link>
          <Link className="studio-row" href={"/tickets"+query}>QA tickets <span className="tag ml-auto">{tickets.length}</span></Link>
        </section>
      </div>
      <section className="panel flex flex-wrap items-center justify-between gap-4">
        <div><h2 className="text-lg font-bold">{ready ? "Project archived" : "Project handoff"}</h2>
          <p className="mt-1 text-sm text-muted">{handoff ? "Download a view-only HTML file with project tasks, meeting notes and documents." : "Projects move to the archive when every task is done."}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button className={handoff ? "btn-quiet" : "btn-primary"} onClick={() => setHandoff(!handoff)}>{handoff ? "Back to report" : "Review handoff →"}</button>
          {handoff && <button className="btn-primary" disabled={busy} onClick={() => void download()}>{busy ? "Preparing…" : "Download handoff"}</button>}
        </div>
      </section>
    </div>
  </PageTransition>;
}
