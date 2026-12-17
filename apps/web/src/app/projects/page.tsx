"use client";
import { ProjectOverview } from "@/components/ProjectOverview";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type CSSProperties, type DragEvent } from "react";
import { archivedProjects, BOARD_GROUPS, byPosition, documentProject, DUE_FILTERS, filterTasks, formatDateTime, isOverdue, isTicket, kindLabel, localDate, memberName, positionFor, PRIORITIES, priorityColors, priorityLabel, progress, statusColors, statusFilters, STATUSES, type DueFilter, type Priority, type Project, type Task, type TaskFilter, type TaskStatus } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { AddPerson } from "@/components/AddPerson";
import { ANY_DATE, CalendarFilter, compareDates, hasPeriod, withinDates } from "@/components/CalendarFilter";
import { FileList } from "@/components/Files";
import { AddRow, CellSelect, StatusBar, TableGroup } from "@/components/Board";
import { NewMeeting, NewProject, NewTask } from "@/components/CreationForms";
import { TaskPanel } from "@/components/TaskPanel";
import { Icon } from "@/components/icons";
import { Avatar, Empty, Filter, FilterBar, MoreFilters, Glide, Modal, PageHeader, PageTools, PageTransition, PriorityTag, SearchField, Segmented } from "@/components/ui";

const priorityOptions = PRIORITIES.map((p) => ({ id: p, label: priorityLabel(p) }));
const dueOptions = DUE_FILTERS.filter(({ id }) => id !== "none");
const NO_FILTER: TaskFilter = { query: "", status: "", priority: "", person: "", due: "" };
const TASK_DRAG = "application/x-cohivra-task";
/** The last choice in a Person list; it opens a small window for a new name instead of picking someone. */
const ADD_PERSON = "__add_person";
const count = (n: number, noun = "task") => `${n} ${n === 1 ? noun : `${noun}s`}`;

export default function Projects() {
  const asked = useSearchParams();
  return <ProjectWorkspace key={JSON.stringify([asked.get("status"), asked.get("due"), asked.get("person")])} asked={asked} />;
}

function ProjectWorkspace({ asked }: { asked: ReturnType<typeof useSearchParams> }) {
  const { data, update, canEdit, store } = useWorkspace();
  const router = useRouter();
  const selected = asked.get("project");
  const viewParam = asked.get("view");
  const archiveRequested = asked.get("archive") === "1";
  const view = viewParam === "kanban" ? "kanban" : "table";
  const [filter, setFilter] = useState<TaskFilter>(() => ({
    ...NO_FILTER,
    person: asked.get("person") ?? "",
    status: (asked.get("status") ?? "") as TaskFilter["status"],
    due: dueOptions.find(({ id }) => id === asked.get("due"))?.id ?? "",
  }));
  const [projectLayout, setLayout] = useState<"cards" | "list">("list");
  const [projectDates, setProjectDates] = useState(ANY_DATE);
  const [taskDates, setTaskDates] = useState(ANY_DATE);
  const [open, setOpen] = useState<string | null>(null);
  // The task that asked for a new person from its Person list.
  const [naming, setNaming] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  // The project that is waiting for a yes before it is deleted.
  const [deleting, setDeleting] = useState<string | null>(null);
  const [adding, setAdding] = useState<TaskStatus | null>(null);
  const [meetingProject, setMeetingProject] = useState("");
  const [dropTarget, setDropTarget] = useState("");
  const work = (t: Task) => router.push((isTicket(t) ? "/tickets/" : "/tasks/") + t.id);
  const project = selected === "all" ? undefined : data.projects.find((p) => p.id === selected);
  const everything = selected === "all" || (!selected && !archiveRequested && viewParam !== "projects"
    && (viewParam === "table" || viewParam === "kanban" || !!asked.get("status") || !!asked.get("due")));
  const listing = !project && !everything;
  // A project whose tasks are all done is archived by itself, with everything that belongs to it.
  const archived = archivedProjects(data);
  const archiveView = listing && archiveRequested;
  const active = data.projects.filter((p) => !archived.has(p.id));
  const today = localDate();
  const projectRows = listing && !archiveView ? active.map((project) => ({ project, summary: summarize(data.tasks.filter((task) => task.project_id === project.id), today, project.due_date) })) : [];
  const listedProjects = projectRows.filter(({ summary }) => withinDates(summary.due, projectDates))
    .sort((a, b) => compareDates(a.summary.due, b.summary.due, projectDates.order));
  const showPeople = !!data.members.length;
  // Status, progress and automatic archive must use the same snapshot.
  const tasks = data.tasks;
  const all = project ? tasks.filter((t) => t.project_id === project.id) : tasks.filter((t) => !archived.has(t.project_id));
  const still = !!open || creating || !!adding || !!dropTarget;
  const shown = filterTasks(all, filter).filter((task) => withinDates(task.due_date, taskDates))
    .sort((a, b) => compareDates(a.due_date, b.due_date, taskDates.order) || byPosition(a, b));
  const filtering = Object.values(filter).some(Boolean) || hasPeriod(taskDates);
  const set = (patch: TaskFilter) => setFilter({ ...filter, ...patch });
  const projectName = (id: string) => data.projects.find((p) => p.id === id)?.name ?? "";

  function setBoardParam(key: "project" | "view", value: string) {
    const url = new URL(window.location.href);
    url.searchParams.set(key, value);
    if (key === "project") {
      url.searchParams.delete("archive");
      if (url.searchParams.get("view") === "projects") url.searchParams.delete("view");
    }
    window.history.replaceState(null, "", url);
  }

  function moveTask(task: Task, status: TaskStatus, before?: Task) {
    if (!canEdit || task.id === before?.id) return;
    const projectTasks = tasks.filter((t) => t.project_id === task.project_id);
    const position = positionFor(projectTasks, task.id, before?.project_id === task.project_id ? before.id : undefined);
    void update("tasks", task.id, { status, position });
  }

  function dragTask(e: DragEvent, task: Task) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(TASK_DRAG, task.id);
  }

  const dragOver = (target: string) => (e: DragEvent) => {
    if (!canEdit || !e.dataTransfer.types.includes(TASK_DRAG)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setDropTarget(target);
  };
  const drop = (status: TaskStatus, before?: Task, groupStatuses?: TaskStatus[]) => (e: DragEvent) => {
    if (!canEdit || !e.dataTransfer.types.includes(TASK_DRAG)) return;
    e.preventDefault();
    e.stopPropagation();
    setDropTarget("");
    const task = all.find((t) => t.id === e.dataTransfer.getData(TASK_DRAG));
    if (task) moveTask(task, groupStatuses?.includes(task.status) ? task.status : status, before);
  };
  const columns = ["Task", ...(everything ? ["Project"] : []), ...(showPeople ? ["Person"] : []), "Status", "Priority", "Due date"];
  const widths = [...(everything ? [8] : []), ...(showPeople ? [5] : []), 8.5, 7.5, 9.5];
  const layout = { "--board-min": `${12 + widths.reduce((sum, w) => sum + w, 0)}rem`, ...Object.fromEntries(widths.map((w, i) => [`--col-${i + 2}`, `${w}rem`])) } as CSSProperties;

  const row = (t: Task, group: (typeof BOARD_GROUPS)[number], items: Task[]) => {
    const comments = data.comments.filter((c) => c.task_id === t.id).length;
    return (
      <Glide key={t.id} id={`row-${t.id}`} still={still} steady>
        <tr onDragOver={dragOver(t.id)} onDrop={drop(group.addStatus, t, group.statuses)} data-drop={dropTarget === t.id || undefined}
          className="data-[drop]:outline-2 data-[drop]:-outline-offset-2 data-[drop]:outline-accent">
          <td>
            <div className="flex items-center">
              {canEdit && <button type="button" draggable aria-label={`Reorder ${t.title}`} aria-keyshortcuts="ArrowUp ArrowDown"
                title="Drag or use the up and down arrows" className="grid h-11 w-7 shrink-0 cursor-grab place-items-center text-muted hover:text-accent active:cursor-grabbing"
                onDragStart={(e) => dragTask(e, t)} onDragEnd={() => setDropTarget("")}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                  e.preventDefault();
                  const siblings = items.filter((item) => item.project_id === t.project_id);
                  const index = siblings.indexOf(t);
                  if (e.key === "ArrowUp" && index > 0) moveTask(t, t.status, siblings[index - 1]);
                  if (e.key === "ArrowDown" && index < siblings.length - 1) moveTask(t, t.status, siblings[index + 2]);
                }}>
                <Icon name="grip" className="size-4" />
              </button>}
              {/* The name opens the task or ticket. The small button at the end opens the quick details. */}
              <button type="button" onClick={() => work(t)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 text-left hover:text-accent">
                <span className="min-w-0 flex-1 truncate font-medium" title={t.title}>{isTicket(t) && <Icon name="tickets" className="mr-1 inline size-4 text-accent" />}{t.title}</span>
                {!!comments && <span className="tabular rounded-full bg-accent-soft px-1.5 text-[11px] font-semibold text-accent" title={`${comments} comments`}>{comments}</span>}
              </button>
              <button type="button" aria-label={`Details of ${t.title}`} title="Details, comments and delete" onClick={() => setOpen(t.id)} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunken hover:text-accent">
                <Icon name="settings" className="size-4" />
              </button>
            </div>
          </td>
          {everything && <td className="task-project"><span className="block px-2 py-1 text-center text-[0.8125rem] text-muted wrap-anywhere">{projectName(t.project_id)}</span></td>}
          {showPeople && (
            <td className="task-owner">
              <label className="relative flex h-11 items-center justify-center">
                <Avatar name={memberName(data, t.assignee_id)} />
                <select aria-label={`Who does ${t.title}`} className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default" disabled={!canEdit} value={t.assignee_id ?? ""} onChange={(e) => {
                  if (e.target.value === ADD_PERSON) return setNaming(t);
                  void update("tasks", t.id, { assignee_id: e.target.value || null });
                }}>
                  <option value="">Unassigned</option>
                  {data.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
                  {canEdit && <option value={ADD_PERSON}>+ Add a person…</option>}
                </select>
              </label>
            </td>
          )}
          <td className="task-state"><CellSelect label={`Status of ${t.title}`} value={t.status} colors={statusColors[t.status]} options={STATUSES} disabled={!canEdit} onChange={(s) => moveTask(t, s)} /></td>
          <td className="task-priority"><CellSelect<Priority> label={`Priority of ${t.title}`} value={t.priority} colors={priorityColors[t.priority]} options={priorityOptions} disabled={!canEdit} onChange={(priority) => void update("tasks", t.id, { priority })} /></td>
          <td className="task-date">
            <input type="date" aria-label={`Due date of ${t.title}`} className={`cell-input tabular ${isOverdue(t) ? "font-semibold text-danger" : t.due_date ? "" : "text-muted"}`} disabled={!canEdit} value={t.due_date ?? ""} onChange={(e) => void update("tasks", t.id, { due_date: e.target.value || null })} />
          </td>
        </tr>
      </Glide>
    );
  };

  const card = (t: Task) => (
    <Glide key={t.id} id={`card-${t.id}`} still={still}>
      <li draggable={canEdit} onDragStart={(e) => { dragTask(e, t); e.currentTarget.dataset.dragging = ""; }} onDragEnd={(e) => { delete e.currentTarget.dataset.dragging; setDropTarget(""); }}
        onDragOver={dragOver(t.id)} onDrop={drop(t.status, t)} data-drop={dropTarget === t.id || undefined}
        className={`rounded-md border border-line bg-surface p-3 transition-opacity hover:border-accent data-dragging:opacity-40 data-[drop]:ring-2 data-[drop]:ring-accent ${canEdit ? "cursor-grab active:cursor-grabbing" : ""}`}>
        <div className="flex items-start gap-1.5">
          {canEdit && <span draggable aria-hidden="true" title="Drag to move task" className="-ml-1 flex h-7 w-6 shrink-0 items-center justify-center text-muted">
            <Icon name="grip" className="size-4" />
          </span>}
          <button type="button" onClick={() => work(t)} className="pressable block min-w-0 flex-1 text-left">
            {(everything || t.due_date) && <span className={`tabular block text-xs font-medium ${isOverdue(t) ? "text-danger" : "text-muted"}`}>{[everything && projectName(t.project_id), t.due_date && `Due ${t.due_date}`].filter(Boolean).join(" · ")}</span>}
            <span className="mt-1 block text-[0.9375rem] font-semibold leading-snug">{t.title}</span>
          </button>
          <button type="button" aria-label={`Details of ${t.title}`} title="Details, comments and delete" onClick={() => setOpen(t.id)} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-sunken hover:text-accent">
            <Icon name="settings" className="size-4" />
          </button>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <PriorityTag priority={t.priority} />
          {showPeople && <Avatar name={memberName(data, t.assignee_id)} />}
        </div>
        {canEdit && (
          <div className="mt-2.5 overflow-hidden rounded-lg">
            <CellSelect label={`Move ${t.title}`} value={t.status} colors={statusColors[t.status]} options={STATUSES} onChange={(s) => moveTask(t, s)} />
          </div>
        )}
      </li>
    </Glide>
  );

  if (project && viewParam === "overview") return <ProjectOverview project={project} />;
  return (
    <PageTransition>
      <PageTools>
        <PageHeader title={project?.name ?? (everything ? "Tasks" : archiveView ? "Archive" : "Projects")}
          back={project ? (archived.has(project.id) ? { href: "/projects?archive=1", label: "Archive" } : { href: "/projects", label: "Projects" }) : undefined}
          calendar={listing
            ? !archiveView && !!active.length && <CalendarFilter key="projects" value={projectDates} onChange={setProjectDates} dateLabel="Project due date" dates={projectRows.map(({ summary }) => summary.due)} />
            : <CalendarFilter key="tasks" value={taskDates} onChange={setTaskDates} dateLabel="Task due date" dates={all.map((task) => task.due_date)} />}
          note={everything ? "View and manage tasks across your active projects."
            : archiveView ? "Projects move here once all their tasks are done."
            : listing ? `Track deadlines and progress.${active.length ? ` ${count(listedProjects.length, "project")} shown.` : ""}`
            : [project?.description?.trim(), project && archived.has(project.id) ? "Archived · All tasks complete" : `${progress(all)}% done`].filter(Boolean).join(" · ")}>
          {canEdit && listing && !archiveView && <button type="button" className="btn-primary" onClick={() => setCreating(true)}><Icon name="plus" className="size-4" />New project</button>}
          {!listing && canEdit && !data.projects.length && <Link href="/projects" className="btn-primary">Go to projects</Link>}
          {!listing && canEdit && !!data.projects.length && <button type="button" className="btn-primary" onClick={() => setAdding("todo")}><Icon name="plus" className="size-4" />New task</button>}
        </PageHeader>
        {listing && (
          <nav aria-label="Project views" className={"mb-4 flex flex-wrap items-center gap-2" + (!archiveView ? "" : " md:hidden")}>
            {!archiveView && <Segmented label="Project layout" value={projectLayout} options={[{id:"list",label:"List"},{id:"cards",label:"Cards"}]} onChange={setLayout} />}
            <div className="flex gap-2 md:hidden">
              {!archiveView ? <Link href="/projects?project=all" className="btn-quiet">Task board</Link> : <Link href="/projects" className="btn-quiet">Projects</Link>}
              {!archiveView && <Link href="/projects?archive=1" className="btn-quiet">Archive</Link>}
            </div>
          </nav>
        )}
        {!listing && !!data.projects.length && (
          <div className="mb-1">
            <div className="flex flex-wrap items-center gap-3 pb-3">
              <Segmented label="Board view" value={view} onChange={(mode) => setBoardParam("view", mode)} options={[{ id: "table", label: "List" }, { id: "kanban", label: "Kanban" }]} />
              {project && canEdit && <button type="button" className="btn-quiet" onClick={() => setMeetingProject(project.id)}><Icon name="plus" className="size-4" />New meeting</button>}
            </div>
            <div className="flex flex-wrap items-start gap-x-3">
              <FilterBar active={filtering || !!taskDates.order || !!project} onClear={() => {
                setFilter(NO_FILTER);
                setTaskDates(ANY_DATE);
                const url = new URL(window.location.href);
                url.searchParams.set("project", "all");
                for (const key of ["due", "status", "person"]) url.searchParams.delete(key);
                window.history.replaceState(null, "", url);
              }}>
                <div className="w-full max-w-full md:w-56"><SearchField label="Search tasks" placeholder="Search tasks" value={filter.query ?? ""} onChange={(e) => set({ query: e.target.value })} /></div>
                {(active.length > 0 || project) && <Filter label="Project" value={project?.id ?? ""}
                  options={[{ id: "", label: "All projects" }, ...data.projects.filter(({ id }) => id === project?.id || !archived.has(id)).map(({ id, name }) => ({ id, label: name }))]}
                  onChange={(id) => setBoardParam("project", id || "all")} />}
                <Filter label="Status" value={filter.status ?? ""} onChange={(v) => set({ status: v as TaskFilter["status"] })} options={statusFilters(filter.status)} />
                <MoreFilters values={[filter.priority, filter.due, filter.person]}>
                  <Filter label="Priority" value={filter.priority ?? ""} onChange={(v) => set({ priority: v as Priority | "" })} options={[{ id: "", label: "Any priority" }, ...priorityOptions]} />
                  <Filter label="Due date" value={filter.due ?? ""} onChange={(v) => set({ due: v as DueFilter })} options={dueOptions} />
                  {showPeople && <Filter label="Person" value={filter.person ?? ""} onChange={(v) => set({ person: v })} options={[{ id: "", label: "Anyone" }, ...data.members.map((m) => ({ id: m.user_id, label: m.full_name }))]} />}
                </MoreFilters>
              </FilterBar>
            </div>
          </div>
        )}
      </PageTools>
      {archiveView ? (
        <ArchiveList onDelete={setDeleting} onOpenTask={work} />
      ) : !data.projects.length ? (
        <Empty icon="projects">Create a project to start listing your tasks.</Empty>
      ) : listing ? (
        active.length ? <ProjectTable cards={projectLayout === "cards"} rows={listedProjects} today={today} onDelete={setDeleting} /> : <Empty icon="archive">Every project is finished.</Empty>
      ) : (
        <>
          <div key={`${project?.id ?? "all"}-${view}`} className="rise">
            {filtering && !shown.length ? <Empty icon="search">No tasks match these filters.</Empty> : view === "table" ? (
              <div className="task-groups space-y-6" style={layout}>
                {BOARD_GROUPS.map((group) => {
                  const items = shown.filter((t) => group.statuses.includes(t.status));
                  if (filtering && !items.length) return null;
                  return (
                    <TableGroup key={group.id} title={group.title} color={group.color} count={count(items.length)} columns={columns}
                      dropZone={{ active: dropTarget === group.id, onDragOver: dragOver(group.id), onDrop: drop(group.addStatus, undefined, group.statuses) }}
                      footer={<tr>{columns.map((c) => <td key={c} className={c === "Task" ? "board-note" : undefined}>{c === "Task" ? `${progress(items)}% done` : c === "Status" ? <StatusBar tasks={items} /> : null}</td>)}</tr>}>
                      {canEdit && project && <AddRow label="Add a task" span={columns.length} onOpen={() => setAdding(group.addStatus)} />}
                      {items.map((item) => row(item, group, items))}
                      {!project && !items.length && <tr><td colSpan={columns.length} className="board-note">No tasks.</td></tr>}
                    </TableGroup>
                  );
                })}
              </div>
            ) : (
              <div aria-label="Kanban board" className="-mx-4 grid snap-x snap-mandatory scroll-px-4 auto-cols-[minmax(16rem,1fr)] grid-flow-col gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:snap-none md:auto-cols-[minmax(13rem,1fr)] md:px-0 xl:auto-cols-[minmax(12rem,1fr)]">
                  {[...STATUSES].sort((a,b) => Number(a.id === "backlog") - Number(b.id === "backlog")).map((column) => {
                    const items = shown.filter((t) => t.status === column.id);
                    return (
                      <section key={column.id} aria-label={column.label} onDragOver={dragOver(column.id)} onDrop={drop(column.id)}
                        data-drop={dropTarget === column.id || undefined} className="min-h-64 snap-start rounded-2xl bg-sunken/70 data-[drop]:bg-accent-soft">
                        <h2 className="flex items-center gap-2 border-b border-line px-3.5 py-2 text-[0.9375rem] font-bold">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: statusColors[column.id].ink }} />
                          <span className="flex-1">{column.label}</span><span className="tabular text-sm text-muted">{items.length}</span>
                        </h2>
                        {canEdit && <button type="button" aria-label={`Add task to ${column.label}`} onClick={() => setAdding(column.id)}
                          className="btn-quiet mx-2.5 mt-2.5"><Icon name="plus" className="size-4" />Add task</button>}
                        <ul className="space-y-2.5 p-2.5">{items.map(card)}</ul>
                      </section>
                    );
                  })}
              </div>
            )}
          </div>
        </>
      )}
      {open && <TaskPanel key={open} taskId={open} onClose={() => setOpen(null)} />}
      {naming && (
        <Modal title="Add a person" onClose={() => setNaming(null)}>
          {(close) => (
            <div className="space-y-3">
              <p className="text-sm text-muted">Type a name, or several separated by commas. The last one is given “{naming.title}”.</p>
              {store.mode === "local"
                ? <AddPerson label="Name" onAddedMany={(ids) => { void update("tasks", naming.id, { assignee_id: ids[ids.length - 1] }); close(); }} />
                : <p className="text-sm">People join online. <Link className="font-semibold text-accent underline" href="/settings">Add them in Settings</Link>.</p>}
            </div>
          )}
        </Modal>
      )}
      {deleting && <DeleteProject key={deleting} projectId={deleting} onClose={() => setDeleting(null)} />}
      {creating && <NewProject onClose={() => setCreating(false)} onCreated={(id) => router.push("/projects?view=overview&project="+id)} />}
      {adding && <NewTask projectId={project?.id ?? active[0]?.id ?? data.projects[0]?.id ?? ""} status={adding} priority={filter.priority || "medium"}
        assigneeId={filter.person || ""} onClose={() => setAdding(null)} />}
      {meetingProject && <NewMeeting projectId={meetingProject} onClose={() => setMeetingProject("")} />}
    </PageTransition>
  );
}

/** Falls back to the last task deadline for projects without a target date. */
function summarize(tasks: Task[], today: string, targetDate?: string | null) {
  const dates = tasks.flatMap((t) => (t.due_date ? [t.due_date] : [])).sort();
  return { total: tasks.length, value: progress(tasks), late: tasks.filter((t) => isOverdue(t, today)).length, due: targetDate ?? dates.at(-1) ?? null, open: tasks.some((t) => t.status !== "done") };
}

/** Every project on one line with its last due date, task count and progress. */
function ProjectTable({ rows, today, onDelete, cards }: { cards: boolean; rows: { project: Project; summary: ReturnType<typeof summarize> }[]; today: string; onDelete: (id: string) => void }) {
  const { canEdit, data } = useWorkspace();
  const router = useRouter();
  const layout = { "--board-min": "35rem", "--col-2": "9rem", "--col-3": "8rem", "--col-4": "11rem", "--col-5": "3.5rem" } as CSSProperties;
  if (!rows.length) return <Empty icon="calendar">No projects match the selected year or month.</Empty>;
  const projects = new Map(rows.map(({project}) => [project.id,project.name]));
  const recent = data.pages.filter(p => p.kind !== "ticket" && projects.has(documentProject(p,data.meetings) ?? ""))
    .sort((a,b) => b.updated_at.localeCompare(a.updated_at)).slice(0,4);
  if (cards) return <>
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
    {rows.map(({ project: p, summary }) => {
      const people = new Set(data.tasks.filter(t => t.project_id === p.id).map(t => t.assignee_id));
      return <article key={p.id} className="panel flex flex-col">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted">{p.key}</span>
          <span className="tag">{count(summary.total, "task")}</span>
        </div>
        <Link href={"/projects?view=overview&project=" + p.id} className="my-5 block flex-1 hover:text-accent">
          <h2 className="text-xl font-bold tracking-tight wrap-anywhere">{p.name}</h2>
          <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description}</p>
        </Link>
        <div className="meter"><span style={{width:summary.value + "%"}} /></div>
        <div className="mt-2 flex justify-between text-sm"><span>{summary.value}% complete</span>
          {summary.due && <time className={summary.due < today ? "text-danger" : ""}>{new Date(summary.due+"T00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"})}</time>}
        </div>
        <div className="mt-5 flex items-center gap-2 border-t border-line pt-4">
          <div className="flex -space-x-1">{data.members.filter(m => people.has(m.user_id)).slice(0,3).map(m => <Avatar key={m.id} name={m.full_name} />)}</div>
          <Link className="ml-auto text-sm font-bold hover:underline" href={"/projects?view=overview&project=" + p.id}>Open →</Link>
          {canEdit && <button onClick={() => onDelete(p.id)} aria-label={"Delete "+p.name} className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger"><Icon name="trash" className="size-4"/></button>}
        </div>
      </article>;
    })}
    </div>
    {!!recent.length && <section className="panel mt-5">
      <div className="panel-heading"><h2>Recently updated</h2><Link href="/meetings?view=documents">Documents →</Link></div>
      {recent.map(page => <Link key={page.id} href={"/documents/"+page.id} className="studio-row">
        <Icon name="documents" className="size-4 shrink-0"/>
        <span className="flex-1 truncate">{page.title}</span>
        <span className="hidden text-sm font-normal text-muted sm:inline">{projects.get(documentProject(page,data.meetings) ?? "")}</span>
        <span className="text-xs text-muted">{formatDateTime(page.updated_at)}</span>
      </Link>)}
    </section>}
  </>;
  return (
    <div className="project-list board-scroll rise" style={layout}>
      <table className="board" aria-label="Projects">
        <thead><tr>
          <th scope="col">Project</th><th scope="col">Due date</th><th scope="col">Tasks</th><th scope="col">Progress</th>
          {canEdit && <th scope="col" aria-label="Actions" />}
        </tr></thead>
        <tbody>
          {rows.map(({ project: p, summary: s }) => {
            const open = () => router.push(`/projects?view=overview&project=${p.id}`, { transitionTypes: ["nav-forward"] });
            const overdue = !!s.due && s.open && s.due < today;
            return (
              <tr key={p.id} onClick={open} className="cursor-pointer hover:[&>td]:bg-sunken/40">
                <td>
                  <Link href={`/projects?view=overview&project=${p.id}`} transitionTypes={["nav-forward"]} onClick={(e) => e.stopPropagation()} className="flex min-h-16 min-w-0 items-center gap-3 px-3 py-2 hover:text-accent">
                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-bold tracking-wide text-accent">
                      {(p.key || p.name).slice(0, 3).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[0.9375rem] font-semibold">{p.name}</span>
                      <span className="block truncate text-[0.8125rem] font-normal text-muted">{p.description || "No description"}</span>
                    </span>
                  </Link>
                </td>
                <td className="tabular text-center">{s.due
                  ? <span className={overdue ? "font-semibold text-danger" : ""} title={overdue ? "The last task is past its due date" : undefined}>{new Date(`${s.due}T00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
                  : <span className="text-muted">No date</span>}</td>
                <td className="text-center">
                  <span className="tabular block leading-tight">{count(s.total)}</span>
                  {s.late > 0 && <span className="tabular block text-xs font-semibold leading-tight text-danger">{s.late} overdue</span>}
                </td>
                <td>
                  <div className="flex items-center gap-2 px-3">
                    <span role="progressbar" aria-label={`${p.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.value} className="block h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-sunken">
                      <span className="bar-fill block h-full bg-accent" style={{ scale: `${s.value / 100} 1` }} />
                    </span>
                    <span className="tabular w-9 shrink-0 text-right text-[0.8125rem] text-muted">{s.value}%</span>
                  </div>
                </td>
                {canEdit && <td className="text-center">
                    <button type="button" aria-label={`Delete ${p.name}`} title="Delete project" onClick={(e) => { e.stopPropagation(); onDelete(p.id); }}
                      className="inline-grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-danger-soft hover:text-danger">
                      <Icon name="trash" className="size-[1.125rem]" />
                    </button>
                </td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Finished projects, each one opening to the work that belongs to it. */
function ArchiveList({ onDelete, onOpenTask }: { onDelete: (id: string) => void; onOpenTask: (task: Task) => void }) {
  const { data, canEdit } = useWorkspace();
  const archived = archivedProjects(data);
  const projects = data.projects.filter((p) => archived.has(p.id));
  if (!projects.length) return <Empty icon="archive">Nothing is archived yet. A project moves here by itself once every one of its tasks is done.</Empty>;
  const rowClass = "flex min-h-10 w-full items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-[0.9375rem] hover:bg-sunken/60";
  const links = (title: string, items: { id: string; href?: string; open?: () => void; label: string; note?: string }[]) => !!items.length && (
    <section>
      <h3 className="mb-1 text-[0.8125rem] font-semibold text-muted">{title} · {items.length}</h3>
      <ul>{items.map((item) => {
        const inside = <><span className="min-w-0 truncate">{item.label}</span>{item.note && <span className="shrink-0 text-[0.8125rem] text-muted">{item.note}</span>}</>;
        return <li key={item.id}>{item.href
          ? <Link href={item.href} transitionTypes={["nav-forward"]} className={rowClass}>{inside}</Link>
          : <button type="button" onClick={item.open} className={rowClass}>{inside}</button>}</li>;
      })}</ul>
    </section>
  );
  return (
    <ul className="group-list rise">
      {projects.map((p) => {
        const mine = data.tasks.filter((t) => t.project_id === p.id);
        const tickets = mine.filter(isTicket);
        const ticketIds = new Set(tickets.map((t) => t.id));
        const pages = data.pages.filter((page) => !(page.task_id && ticketIds.has(page.task_id)) && documentProject(page, data.meetings) === p.id);
        const meetings = data.meetings.filter((m) => m.project_id === p.id);
        const meetingIds = new Set(meetings.map((m) => m.id));
        const taskIds = new Set(mine.map((t) => t.id));
        // Files kept for the project itself, for one of its tasks or for one of its meetings.
        const files = data.documents.filter((d) => d.project_id === p.id || (d.task_id && taskIds.has(d.task_id)) || (d.meeting_id && meetingIds.has(d.meeting_id)));
        return (
          <li key={p.id}>
            <details className="group">
              <summary className="row cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <Icon name="forward" className="size-4 shrink-0 text-muted transition-[rotate] duration-200 group-open:rotate-90" />
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-bold tracking-wide text-accent">{(p.key || p.name).slice(0, 3).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-semibold">{p.name}</span>
                  <span className="block truncate text-[0.8125rem] text-muted">{[count(mine.length), pages.length && count(pages.length, "document"), meetings.length && count(meetings.length, "meeting")].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">Done</span>
              </summary>
              <div className="space-y-4 pb-4 pl-12 pr-3">
                <Link href={`/projects?project=${p.id}`} transitionTypes={["nav-forward"]} className="btn-quiet"><Icon name="projects" className="size-4" />Open the board</Link>
                {links("Tasks", mine.filter((t) => !isTicket(t)).sort((a, b) => a.number - b.number).map((t) => ({ id: t.id, open: () => onOpenTask(t), label: t.title, note: [data.comments.some((c) => c.task_id === t.id) && "Comments", t.due_date && `Due ${t.due_date}`].filter(Boolean).join(" · ") })))}
                {links("Tickets", tickets.map((t) => ({ id: t.id, href: `/tickets/${t.id}`, label: t.title })))}
                {links("Documents", pages.map((page) => ({ id: page.id, href: `/documents/${page.id}`, label: page.title, note: kindLabel(page.kind) })))}
                {links("Meetings", meetings.map((m) => ({ id: m.id, href: `/meetings/${m.id}`, label: m.title, note: formatDateTime(m.starts_at) })))}
                {!!files.length && <section><h3 className="mb-1 text-[0.8125rem] font-semibold text-muted">Files · {files.length}</h3><FileList files={files} /></section>}
                {canEdit && <button type="button" className="btn-danger" onClick={() => onDelete(p.id)}><Icon name="trash" className="size-4" />Delete project</button>}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

/** Asks first, and says what goes with the project and what stays. */
function DeleteProject({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { data, remove } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const project = data.projects.find((p) => p.id === projectId);
  const tasks = data.tasks.filter((t) => t.project_id === projectId);
  const taskIds = new Set(tasks.map((t) => t.id));
  const documents = data.pages.filter((p) => p.task_id && taskIds.has(p.task_id)).length;
  const comments = data.comments.filter((c) => taskIds.has(c.task_id)).length;
  const sprints = data.sprints.filter((s) => s.project_id === projectId).length;
  const goes = [
    tasks.length && count(tasks.length, "task"), documents && count(documents, "task document"),
    comments && count(comments, "comment"), sprints && count(sprints, "sprint"),
  ].filter(Boolean);
  if (!project) return null;
  return (
    <Modal title="Delete project" onClose={onClose}>
      {(close) => (
        <div className="space-y-4">
          <p className="text-[0.9375rem]">Are you sure you want to delete <strong>{project.name}</strong>? All the information inside it will be deleted for good{goes.length ? <>: {goes.join(", ")}, with their saved versions</> : ""}. This cannot be undone.</p>
          <p className="text-sm text-muted">Meetings, files and documents are kept, but they will no longer belong to this project.</p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-quiet" autoFocus onClick={close}>Keep project</button>
            <button type="button" className="btn-danger" disabled={busy} onClick={() => {
              setBusy(true);
              void remove("projects", project.id).then((done) => { if (done) close(); else setBusy(false); });
            }}><Icon name="trash" className="size-4" />Delete project</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
