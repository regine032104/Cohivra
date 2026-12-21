import { Link } from "react-router-dom";
import { Suspense, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { workSummary, isOverdue, isTicket, STATUSES } from "@cohivra/shared";
import { statusColors } from "@/lib/workColors";
import { useWorkspace } from "@cohivra/shared/react";
import { Filter, PageHeader, PageTools, PageTransition } from "@/components/ui";
import { Metrics } from "@/components/Metrics";
import { downloadSharePage } from "@/lib/share";
import type { WebSnapshot } from "@/lib/backend";
import "./reports.css";

export default function Reports() {
  return <Suspense><ProjectReport /></Suspense>;
}

function ProjectReport() {
  const { data, store, fail } = useWorkspace();
  const [params] = useSearchParams();
  const [selected, select] = useState(params.get("project"));
  const [busy, setBusy] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const project = data.projects.find(p => p.id === selected) ?? data.projects[0];
  if (!project) return <>
    <PageTools><PageHeader title="Reports" note="Track progress, check outstanding issues and prepare a handoff." /></PageTools>
    <div className="panel">Create a project to see its report. <Link to="/projects" className="font-bold">Go to projects →</Link></div>
  </>;
  const tasks = data.tasks.filter(t => t.project_id === project.id);
  const report = (data as WebSnapshot).reports?.[project.id];
  const statusCount = (status: string) => report ? report.statuses[status] ?? 0 : tasks.filter(t => t.status === status).length;
  const done = statusCount("done");
  const delivery = workSummary(tasks);
  const tickets = tasks.filter(isTicket);
  const resolved = report?.resolved ?? tickets.filter(t => t.status === "done").length;
  const meetings = data.meetings.filter(m => m.project_id === project.id && m.status !== "cancelled");
  const pages = data.pages.filter(p => !p.meeting_id && !p.task_id && p.project_id === project.id);
  const minutes = report?.minutes ?? meetings.filter(m => data.pages.some(p => p.kind === "mom" && p.meeting_id === m.id)).length;
  const maxCount = Math.max(1, ...STATUSES.map(s => statusCount(s.id)));
  const ready = done > 0 && done === tasks.length;
  const handoffTitle = handoff ? (ready ? "Work complete" : "Review outstanding work") : "Project handoff";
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
    <div className="project-report print-area grid gap-5">
      <h2 className="hidden text-2xl font-bold print:block">{project.name} · Project report</h2>
      <Metrics items={[
        {label:"Tasks complete",value:delivery.total ? delivery.done+" / "+delivery.total : "None",note:delivery.blocked.length+" blocked work "+(delivery.blocked.length===1?"item":"items"),href:"/projects"+query},
        {label:"QA resolved",value:tickets.length ? resolved+" / "+tickets.length : "None",note:tickets.length-resolved+" still open",href:"/tickets"+query},
        {label:"Meetings",value:meetings.length,note:minutes+" with minutes",href:"/meetings"+query},
        {label:"Overdue",value:tasks.filter(t => isOverdue(t)).length,note:"Past their due date",href:"/projects"+query+"&due=overdue"},
      ]}/>
      <div className="studio-columns">
        <section className="panel report-status">
          <div className="panel-heading"><h2>Work items by status including QA</h2></div>
          <div className="report-bars flex h-52 items-end gap-2 border-b border-line">
            {STATUSES.map(s => {
              const n = statusCount(s.id);
              return <div className="flex h-full flex-1 flex-col justify-end text-center" key={s.id}>
                <b>{n}</b><div className="mt-2 rounded-t-lg" style={{height: (n / maxCount * 80)+"%",backgroundColor:statusColors[s.id].ink}} />
              </div>;
            })}
          </div>
          <div className="mt-2 flex gap-2 text-center text-xs text-muted">{STATUSES.map(s => <span key={s.id} className="flex-1">{s.label}</span>)}</div>
        </section>
        <section className="panel">
          <div className="panel-heading"><h2>Project records</h2></div>
          <Link className="studio-row" to={"/meetings"+query+"&view=minutes"}>Meeting minutes <span className="tag ml-auto">{minutes}</span></Link>
          <Link className="studio-row" to={"/meetings"+query+"&view=documents"}>Standalone documents <span className="tag ml-auto">{pages.length}</span></Link>
          <Link className="studio-row" to={"/tickets"+query}>QA tickets <span className="tag ml-auto">{tickets.length}</span></Link>
        </section>
      </div>
      <section className="panel report-handoff flex flex-wrap items-center justify-between gap-4">
        <div><h2 aria-live="polite">{project.archived_at ? "Project archived" + (handoff ? " · " + handoffTitle : "") : handoffTitle}</h2>
          <p className="mt-1 text-sm text-muted">{handoff ? "Download a view-only HTML file with project tasks, meeting notes and documents." : "Review tasks, meeting notes and documents before sharing."}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button className={handoff ? "btn-quiet" : "btn-primary"} onClick={() => setHandoff(!handoff)}>{handoff ? "Back to report" : "Review handoff →"}</button>
          {handoff && <button className="btn-primary" disabled={busy} onClick={() => void download()}>{busy ? "Preparing…" : "Download handoff"}</button>}
        </div>
      </section>
    </div>
  </PageTransition>;
}
