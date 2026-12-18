"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PalettePreview } from "@/components/PalettePreview";
import { Suspense, useDeferredValue, useState } from "react";
import { archivedProjects, isTicket, memberName, PRIORITIES, priorityLabel, STATUSES, statusLabel, type Task } from "@cohivra/shared";
import { statusColors } from "@/lib/workColors";
import { useWorkspace } from "@cohivra/shared/react";

import { ANY_DATE, CalendarFilter, compareDates, hasPeriod, withinDates } from "@/components/CalendarFilter";
import { NewTicket } from "@/components/CreationForms";
import { Icon } from "@/components/icons";
import { Empty, Filter, FilterBar, MoreFilters, Glide, PageHeader, PageTools, PageTransition, PriorityTag, SearchField } from "@/components/ui";

export default function Tickets() {
  return <Suspense><TicketList /></Suspense>;
}

function TicketList() {
  const asked = useSearchParams();
  const { data, remove, canEdit } = useWorkspace();
  const [query, setQuery] = useState("");
  const [project, setProject] = useState(asked.get("project") ?? "");
  const [status, setStatus] = useState(asked.get("status") ?? "");
  const [priority, setPriority] = useState("");
  const [person, setPerson] = useState("");
  const [dates, setDates] = useState(ANY_DATE);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const tasks = useDeferredValue(data.tasks);
  // Tickets of a finished project are in the archive.
  const archived = archivedProjects(data);
  const pages = useDeferredValue(data.pages);
  const text = (t: Task) => `${t.title} ${t.description} ${pages.find((p) => p.task_id === t.id && p.kind === "ticket")?.excerpt ?? ""}`.toLowerCase();
  const tickets = tasks.filter((t) => isTicket(t) && (project ? t.project_id === project : !archived.has(t.project_id)));
  const shown = tickets
    .filter((t) => (!status || (status === "open" ? t.status !== "done" : t.status === status)) && (!priority || t.priority === priority) && (!person || t.assignee_id === person)
      && withinDates(t.due_date, dates) && text(t).includes(query.trim().toLowerCase()))
    .sort((a, b) => compareDates(a.due_date, b.due_date, dates.order) || b.created_at.localeCompare(a.created_at));
  const filtering = !!(query || project || status || priority || person || hasPeriod(dates));

  async function deleteTicket(ticket: Task) {
    if (!window.confirm(`Delete “${ticket.title}” and its details and comments? Attached files stay in Documents.`)) return;
    setDeleting(true);
    await remove("tasks", ticket.id);
    setDeleting(false);
  }

  return (
    <PageTransition>
      <PalettePreview />
      <PageTools>
        <PageHeader title="QA tickets" note="Track issues, review screenshots and verify fixes."
          calendar={<CalendarFilter value={dates} onChange={setDates} dateLabel="Ticket due date" dates={tickets.map((ticket) => ticket.due_date)} />}>
          {canEdit && <button type="button" className="btn-primary" onClick={() => setCreating(true)}><Icon name="plus" className="size-4" />New ticket</button>}
        </PageHeader>
        <FilterBar active={filtering || !!dates.order} onClear={() => { setQuery(""); setProject(""); setStatus(""); setPriority(""); setPerson(""); setDates(ANY_DATE);
          const url = new URL(window.location.href);
          url.searchParams.delete("status");
          url.searchParams.delete("project");
          window.history.replaceState(null, "", url);
        }}>
          <SearchField label="Search tickets" placeholder="Search tickets" className="max-w-64" value={query} onChange={(e) => setQuery(e.target.value)} />
          {!!data.projects.length && <Filter label="Project" value={project} onChange={setProject} options={[{ id: "", label: "All projects" }, ...data.projects.filter((p) => p.id === project || !archived.has(p.id)).map((p) => ({ id: p.id, label: p.name }))]} />}
          <Filter label="Status" value={status} onChange={setStatus} options={[{ id: "", label: "Any status" }, { id: "open", label: "Open" }, ...STATUSES]} />
          <MoreFilters values={[priority, person]}>
            <Filter label="Priority" value={priority} onChange={setPriority} options={[{ id: "", label: "Any priority" }, ...PRIORITIES.map((p) => ({ id: p, label: priorityLabel(p) }))]} />
            {data.members.length > 1 && <Filter label="Person" value={person} onChange={setPerson} options={[{ id: "", label: "Anyone" }, ...data.members.map((m) => ({ id: m.user_id, label: m.full_name }))]} />}
          </MoreFilters>
        </FilterBar>
      </PageTools>
      <div className="list-summary" role="status">{shown.length} {shown.length === 1 ? "ticket" : "tickets"} · {shown.filter(t => t.status !== "done").length} open · {shown.filter(t => t.priority === "urgent" && t.status !== "done").length} urgent</div>
      {shown.length ? (
        <table className="work-table ticket-list" aria-label="QA tickets">
          <thead><tr><th>Ticket</th><th>Issue</th><th>Priority</th><th>Assigned to</th><th>Due date</th><th>Status</th>{canEdit && <th aria-label="Actions" />}</tr></thead>
          <tbody>{shown.map(t => {
            const project = data.projects.find(p => p.id === t.project_id);
            const colors = statusColors[t.status];
            return <Glide key={t.id} id={`ticket-${t.id}`} still={creating} steady>
              <tr>
                <td className="ticket-key">{project?.key}-{t.number}</td>
                <td className="ticket-title"><Link className="row-link" href={"/tickets/"+t.id}>{t.title}</Link><small>{project?.name}</small></td>
                <td className="ticket-priority"><PriorityTag priority={t.priority} /></td>
                <td className="ticket-owner">{t.assignee_id ? memberName(data,t.assignee_id) : "Unassigned"}</td>
                <td className="ticket-date">{t.due_date ? <time dateTime={t.due_date}>{new Date(t.due_date+"T00:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}</time> : "No due date"}</td>
                <td className="ticket-status"><span data-state={t.status} style={{ color:colors.ink, backgroundColor:colors.bg }}>{statusLabel(t.status)}</span></td>
                {canEdit && <td className="ticket-remove"><button type="button" aria-label={"Delete ticket "+t.title} title="Delete ticket" className="icon-action" disabled={deleting} onClick={() => void deleteTicket(t)}><Icon name="trash" className="size-4" /></button></td>}
              </tr>
            </Glide>;
          })}</tbody>
        </table>
      ) : <Empty icon="tickets">{filtering ? "No matching tickets. Try clearing the filters." : "No tickets yet."}</Empty>}
      {creating && <NewTicket projectId={project} onClose={() => setCreating(false)} />}
    </PageTransition>
  );
}
