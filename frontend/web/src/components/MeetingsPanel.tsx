import { MemberAvatar } from "@/components/MemberAvatar";
import { archivedProjects } from "@/lib/projectArchive";
import { usePhone } from "@/lib/usePhone";
import { Link, useSearchParams } from "react-router-dom";
import { useDeferredValue, useState, ViewTransition, type ReactNode, type CSSProperties } from "react";
import { formatDateTime, meetingGroups, type Meeting } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { ANY_DATE, compareDates, hasPeriod, withinDates, type CalendarSelection } from "@/components/CalendarFilter";
import { TableGroup } from "@/components/Board";
import { Empty, Filter, FilterBar, Glide, PageTools, SearchField, Segmented } from "@/components/ui";

const COLUMNS = ["Meeting", "Date", "Attendees", "Tasks", "Minutes"];
const WIDTHS = { "--board-min": "44rem", "--col-2": "12.5rem", "--col-3": "7rem", "--col-4": "5.5rem", "--col-5": "8rem" } as CSSProperties;
type View = "all" | "attended" | "minutes";

export function MeetingsPanel({ project, dates, onDatesChange, view, header, creating, onProjectChange }: { creating: boolean; onProjectChange: (id: string) => void; view: View; header: ReactNode; project: string; dates: CalendarSelection; onDatesChange: (next: CalendarSelection) => void }) {
  const { data, canEdit } = useWorkspace();
  const phone = usePhone();
  const [, setSearchParams] = useSearchParams();
  const minutesOnly = view === "minutes";
  function setView(next: View) {
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    setSearchParams(url.searchParams, { replace: true });
  }
  const [query, setQuery] = useState("");
  const meetings = useDeferredValue(data.meetings);
  const archived = archivedProjects(data);
  const projects = data.projects.filter(p => p.id === project || !archived.has(p.id));
  const projectNames = new Map(projects.map(p => [p.id, p.name]));
  const search = phone ? "" : query.trim().toLowerCase();
  const matches = (m: Meeting) => (!phone || !m.project_id || projectNames.has(m.project_id))
    && (project ? m.project_id === project : !(m.project_id && archived.has(m.project_id)))
    && (!search || `${m.title} ${m.description ?? ""} ${m.location} ${m.agenda} ${m.minutes} ${m.decisions} ${data.pages.filter((p) => p.meeting_id === m.id).map((p) => p.excerpt).join(" ")}`.toLowerCase().includes(search));
  const filtering = !!(search || project || hasPeriod(dates));
  const minutes = new Set(data.pages.filter((p) => p.kind === "mom" && p.meeting_id).map((p) => p.meeting_id));
  const listed = meetings.filter((m) => (view !== "attended" || m.attendee_ids.includes(data.userId)) && (view !== "minutes" || minutes.has(m.id)) && matches(m) && withinDates(m.starts_at, dates));
  const groups = meetingGroups(listed).filter((g) => phone ? g.meetings.length > 0
    : view === "attended" ? g.id === "past" : (g.id !== "cancelled" || g.meetings.length) && (!(filtering || minutesOnly) || g.meetings.length));
  if (dates.order) for (const group of groups) group.meetings.sort((a, b) => compareDates(a.starts_at, b.starts_at, dates.order));
  const projectFilter = !!projects.length && <Filter label="Project" value={project} onChange={onProjectChange}
    options={[{ id: "", label: "All projects" }, ...projects.map(p => ({ id: p.id, label: p.name }))]} />;

  function emptyMessage() {
    if (minutesOnly && phone) return canEdit ? "No minutes here yet. Select Write minutes in Meetings to get started." : "No minutes here yet.";
    if (filtering) return "No meetings match these filters.";
    if (minutesOnly) return "Open a meeting in Meetings and select Write minutes to start a record.";
    if (view === "attended") return "No past meetings list you as an attendee.";
    return canEdit ? "No meetings yet. Use Create to schedule one." : "No meetings yet.";
  }

  const row = (m: Meeting) => {
    const actions = data.tasks.filter((t) => t.meeting_id === m.id);
    const href = `/meetings/${m.id}`;
    const hasMinutes = minutes.has(m.id);
    return (
      <Glide key={m.id} id={`meeting-row-${m.id}`} still={creating}>
        <tr>
          <td>
            <Link to={minutesOnly ? href + "/minutes" : href} className="flex min-h-11 items-center px-3 hover:text-accent">
              <ViewTransition name={`meeting-${m.id}`} share="auto" default="none"><span className="block min-w-0 truncate font-semibold">{m.title}</span></ViewTransition>
            </Link>
            {phone && !project && m.project_id && <span className="block truncate px-3 pb-1 text-xs text-muted">{projectNames.get(m.project_id)}</span>}
          </td>
          <td className="tabular text-center text-[0.8125rem]">{formatDateTime(m.starts_at)}</td>
          <td>
            <span className="flex justify-center -space-x-1.5">
              {m.attendee_ids.slice(0, 3).map((id) => <MemberAvatar key={id} userId={id} />)}
              {m.attendee_ids.length > 3 && <span className="tabular flex size-7 items-center justify-center rounded-full bg-sunken text-[11px] font-semibold">+{m.attendee_ids.length - 3}</span>}
            </span>
          </td>
          <td className="tabular text-center">{actions.length ? `${actions.filter((t) => t.status === "done").length}/${actions.length}` : "0"}</td>
          <td className="text-center">
            {minutesOnly ? <Link className="inline-flex min-h-10 items-center text-sm font-medium text-accent hover:underline" to={href}>Details</Link> : (hasMinutes || canEdit) ? <Link to={`${href}/minutes`} aria-label={`${hasMinutes ? "Open" : "Write"} minutes for ${m.title}`}
              className="inline-flex min-h-10 items-center px-2 text-[0.8125rem] font-medium text-accent hover:underline">{hasMinutes ? "Open minutes" : "Write minutes"}</Link>
              : <span className="text-xs text-muted">No minutes</span>}
          </td>
        </tr>
      </Glide>
    );
  };

  return (
    <section aria-label="Meetings">
      <PageTools>
        {header}
        {phone ? (projects.length > 1 || !!project) && <div className="phone-meeting-filters">
          {projectFilter}
        </div> : <FilterBar active={filtering || !!dates.order || view === "attended"} onClear={() => { setQuery(""); onProjectChange(""); onDatesChange(ANY_DATE); if (!minutesOnly) setView("all"); }}>
          <SearchField label="Search meetings" placeholder="Search meetings and notes" className="max-w-64" value={query} onChange={(e) => setQuery(e.target.value)} />
          {projectFilter}
          {!minutesOnly && <Segmented label="Show meetings" value={view} onChange={setView} options={[{ id: "all", label: "All" }, { id: "attended", label: "I attended" }]} />}
        </FilterBar>}
      </PageTools>
      <div key={view} className="rise">
        {!groups.some((group) => group.meetings.length) ? (
          <Empty icon="meetings">{emptyMessage()}</Empty>
        ) : (
          <div className="meeting-groups space-y-6" style={WIDTHS}>
            {groups.map((g) => (
              <TableGroup key={g.id} title={g.title} color={g.color} count={`${g.meetings.length} ${g.meetings.length === 1 ? "meeting" : "meetings"}`} columns={minutesOnly ? ["Minutes", "Date", "Attendees", "Tasks", "Meeting"] : COLUMNS} closed={g.id === "cancelled"}>
                {g.meetings.map(row)}
                {!g.meetings.length && <tr><td colSpan={COLUMNS.length} className="board-note">No meetings.</td></tr>}
              </TableGroup>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
