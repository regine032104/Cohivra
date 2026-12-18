
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import { downloadBlob } from "@/lib/download";
import { timelinePdf } from "@/lib/timelinePdf";
import { initials, isOverdue, isTicket, memberName, STATUSES, statusLabel, type Project, type Task } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { categories, dayNumber, dayString, monday, pack, schedule, shiftDates, taskCategory, timelineEvents, type TimelineEvent } from "@/lib/timeline";
import { FilePreview } from "./FilePreview";
import { Icon } from "./icons";
import { TaskPanel } from "./TaskPanel";
import { Modal } from "./ui";
import "./timeline.css";

const scales = [50, 75, 100, 125, 150, 200];
const label = (day: number, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) =>
  new Date(dayString(day) + "T12:00:00").toLocaleDateString("en-US", options);
const month = (day: number) => label(day, { month: "long", year: "numeric" });
type Grouping = "category" | "project" | "status" | "person";
type Bar = { task: Task; first: number; last: number; range: boolean };
type EventBar = { event: TimelineEvent; first: number; last: number; range: false };
type Lane = { id: string; name: string; items: (Bar | EventBar)[]; due: { date: string; title: string } | null };
type Selection = { id: string; dates?: ReturnType<typeof shiftDates> };

function TimelineAxis({ start, end, step, today, offset, width }: {
  start: number; end: number; step: number; today: number; offset: number; width: number;
}) {
  // Only render ticks near the viewport, even when deadlines are years apart.
  const first = Math.max(start, monday(start + Math.floor(offset / step)) - 7);
  const last = Math.min(end, first + Math.ceil(width / step) + 21);
  const ticks = [];
  for (let week = first; week < last; week += 7) {
    ticks.push(<div key={week} className="tl-week" style={{ left: (week - start) * step, width: step * 7 }}>
      <span>{(week - start) * step >= offset - 1 && label(week)}</span>
      {Array.from({ length: 7 }, (_, i) => {
        const day = week + i;
        return <span key={i} data-today={day === today || undefined} title={label(day, { dateStyle: "full" })}>{Number(dayString(day).slice(-2))}</span>;
      })}
    </div>);
  }
  return <div className="tl-axis" aria-hidden="true">{ticks}</div>;
}

function TimelineBar({ bar, step, open, canEdit, description, person, today }: {
  person: string; today: string; bar: Bar & { left: number; width: number; row: number }; step: number;
  open: (item: Selection) => void; canEdit: boolean; description: string;
}) {
  const { task, first, last, range, left, width, row } = bar;
  const origin = useRef<number | null>(null);
  const moved = useRef(false);
  const [shift, setShift] = useState(0);
  const duration = (last - first + 1) * step - 4;
  const when = (offset: number) => range && last !== first ? label(first + offset) + " – " + label(last + offset)
    : (task.due_date ? "Due " : "Starts ") + label(first + offset);
  const overdue = isOverdue(task, today);
  const name = [task.title, when(0), overdue && "Overdue", description].filter(Boolean).join(" · ");
  function finish(e: PointerEvent<HTMLButtonElement>) {
    if (origin.current === null) return;
    const days = Math.round((e.clientX - origin.current) / step);
    origin.current = null;
    moved.current = !!days;
    setShift(0);
    if (days) open({ id: task.id, dates: shiftDates(task, days) });
  }
  return <button type="button" className="tl-bar" data-tone={overdue ? "overdue" : task.status} data-movable={canEdit || undefined}
    style={{ left, top: row * 49 + 10, width, transform: `translateX(${shift * step}px)` }}
    data-moving={!!shift || undefined} data-short={range && duration < width || undefined} aria-label={name} title={name}
    onClick={e => { if (!moved.current || !e.detail) open({ id: task.id }); }}
    onPointerDown={e => {
      moved.current = false;
      if (!canEdit || e.button !== 0 || e.pointerType === "touch") return;
      e.currentTarget.setPointerCapture(e.pointerId);
      origin.current = e.clientX;
    }}
    onPointerMove={e => {
      if (origin.current !== null) setShift(Math.round((e.clientX - origin.current) / step));
    }}
    onPointerUp={finish}
    onLostPointerCapture={() => { origin.current = null; setShift(0); }}
    onKeyDown={e => { if (e.key === "Escape") { origin.current = null; moved.current = true; setShift(0); } }}>
    <span className="tl-content">
      {task.assignee_id && <span className="tl-person" title={person}>{initials(person)}</span>}
      {!range && <span className="tl-date">{task.due_date ? "Due" : "Start"}<br />{label(first + shift)}</span>}
      <span className="tl-title">
        {overdue && <Icon name="alert" className="size-3.5 shrink-0" />}
        {task.status === "done" && <Icon name="check" className="size-3.5 shrink-0" />}
        {isTicket(task) && <Icon name="tickets" className="size-3.5 shrink-0" />}
        <span>{task.title}</span>
      </span>
      {range && !!shift && <span className="tl-preview">{when(shift)}</span>}
    </span>
    {range && duration < width && <span className="tl-span" style={{ width: duration }} />}
  </button>;
}

function TimelineEventBar({ bar, projectName, preview }: {
  bar: EventBar & { left: number; width: number; row: number };
  projectName?: string; preview: (id: string) => void;
}) {
  const { event, first, left, width, row } = bar;
  const name = [event.title, event.action + " " + label(first), projectName].filter(Boolean).join(" · ");
  const props = {
    className: "tl-bar tl-event", style: { left, top: row * 49 + 10, width },
    "data-tone": event.category, "aria-label": name, title: name,
    children: <span className="tl-content">
      <span className="tl-date">{event.action}<br />{label(first)}</span>
      <span className="tl-title">
        <Icon name={event.category === "Meetings" ? "meetings" : "documents"} className="size-3.5 shrink-0" />
        <span>{event.title}</span>
      </span>
    </span>,
  };
  return "file" in event
    ? <button type="button" {...props} onClick={() => preview(event.file.id)} />
    : <Link {...props} to={event.href} />;
}

export function TaskTimeline({ tasks, project, today, filtered }: { tasks: Task[]; project?: Project; today: string; filtered: boolean }) {
  const { data, canEdit, fail, store } = useWorkspace();
  const [group, setGroup] = useState<Grouping>("category");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = data.documents.find(file => file.id === previewId);
  const events = useMemo(() => group === "category" && !filtered ? timelineEvents(data, store.mode, project?.id) : [],
    [data, store.mode, project?.id, group, filtered]);
  const [choosing,setChoosing] = useState(false);
  const [busy,setBusy] = useState(false);
  async function download(p: Project) {
    setBusy(true);
    try {
      const blob = await timelinePdf(data,p,today,group === "category" ? events : undefined);
      downloadBlob(p.name.replace(/[^a-zA-Z0-9_-]+/g, "-") + "-timeline.pdf", blob);
      setChoosing(false);
    } catch(error) { fail(error); }
    finally { setBusy(false); }
  }
  const [zoom, setZoom] = useState(2);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [unscheduled, showUnscheduled] = useState(false);
  const [folded, setFolded] = useState<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 900, offset: 0 });
  const focus = useRef<number | null>(null);
  const step = scales[zoom] * .32;
  const now = dayNumber(today);
  const bars: Bar[] = [];
  const missing: Task[] = [];
  for (const task of tasks) {
    const span = schedule(task);
    if (span) bars.push({ ...span, task });
    else missing.push(task);
  }
  const projects = project ? [project] : data.projects.filter(p => tasks.some(t => t.project_id === p.id) || events.some(e => e.projectId === p.id));
  // Follow the Projects list's fallback, distinguishing the last task from an explicit target.
  function deadline(p: Project) {
    const due = p.due_date ?? data.tasks.flatMap(t => t.project_id === p.id && t.due_date ? [t.due_date] : []).sort().at(-1);
    return due ? { date: due, title: p.due_date ? "Project due" : "Last task due" } : null;
  }
  const groups: Lane[] = group === "category"
    ? categories.map(name => ({ id: name, name, items: [], due: null }))
    : group === "project"
    ? projects.map(p => ({ id: p.id, name: p.name, items: bars.filter(b => b.task.project_id === p.id), due: deadline(p) }))
    : group === "status"
      ? STATUSES.map(s => ({ id: s.id, name: s.label, items: bars.filter(b => b.task.status === s.id), due: null }))
      : Array.from(new Set(bars.map(b => b.task.assignee_id)), id => ({
          id: id ?? "none", name: memberName(data, id), items: bars.filter(b => b.task.assignee_id === id), due: null,
        }));
  if (group === "category") {
    const byCategory = new Map(groups.map(g => [g.name, g.items]));
    for (const bar of bars) byCategory.get(taskCategory(bar.task))?.push(bar);
    for (const event of events) {
      const day = dayNumber(event.date);
      byCategory.get(event.category)?.push({ event, first: day, last: day, range: false });
    }
  }
  if (project && group !== "project") {
    groups.push({ id: "deadline", name: "Project deadline", items: [], due: deadline(project) });
  }
  const lanes = groups.filter(g => g.items.length || g.due);
  const hasLanes = lanes.length > 0;
  const itemDates = lanes.flatMap(g => g.items.flatMap(b => [b.first, b.last]));
  const dates = [...itemDates, ...lanes.flatMap(g => g.due ? [dayNumber(g.due.date)] : [])];
  const first = dates.length ? Math.min(...dates) : now;
  const last = dates.length ? Math.max(...dates) : now;
  const start = monday(Math.min(first, now)) - 70;
  const end = monday(Math.max(last, now)) + 105;
  const column = () => heading.current?.offsetWidth ?? 0;
  // A distant project deadline should not push a matching task offscreen.
  const targets = itemDates.length ? itemDates : dates;
  const closest = targets.length ? targets.reduce((a, b) => Math.abs(a - now) <= Math.abs(b - now) ? a : b) : now;
  const anchor = last - first <= 21 ? (first + last) / 2 : closest;

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    function measure() {
      if (el) setViewport({ width: el.clientWidth - column(), offset: el.scrollLeft });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [hasLanes]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const width = el.clientWidth - column();
    const center = (last - first) * step + 190 > width ? closest : anchor;
    const target = focus.current ?? center + .5 + Math.min(92, width / 4) / step;
    el.scrollLeft = (target - start) * step - width / 2;
    focus.current = null;
  }, [anchor, closest, first, last, start, step, hasLanes]);

  function navigate(days: number) {
    const el = scroller.current;
    if (el) el.scrollLeft = days ? el.scrollLeft + days * step : (now - start + .5) * step - viewport.width / 2;
  }
  function magnify(delta: number) {
    if (!delta) return;
    focus.current = start + (viewport.offset + viewport.width / 2) / step;
    setZoom(zoom + delta);
  }
  const leftDate = start + Math.floor(viewport.offset / step);
  const rightDate = start + Math.floor((viewport.offset + viewport.width - 1) / step);
  const rangeTitle = month(leftDate) === month(rightDate) ? month(leftDate)
    : label(leftDate, { month: "short", ...(dayString(leftDate).slice(0,4) !== dayString(rightDate).slice(0,4) && {year:"numeric"}) }) + " – " + month(rightDate);
  const totalWidth = (end - start) * step;
  const names = { category: "Category", project: "Project", status: "Status", person: "Assignee" };

  return <section className="task-timeline" aria-label="Task timeline">
    <div className="tl-tools">
      <h1>Timeline</h1>
      <div className="tl-controls">
        <button type="button" aria-label="Previous week" disabled={viewport.offset <= 0} onClick={() => navigate(-7)}><Icon name="back" className="size-4" /></button>
        <button type="button" onClick={() => navigate(0)}>Today</button>
        <button type="button" aria-label="Next week" disabled={viewport.offset + viewport.width >= totalWidth - 1} onClick={() => navigate(7)}><Icon name="forward" className="size-4" /></button>
      </div>
      <strong>{rangeTitle}</strong>
      <select aria-label="Group timeline by" value={group} onChange={e => {setGroup(e.target.value as Grouping); setFolded([]);}}>
        <option value="category">By category</option>
        <optgroup label="Tasks only">
          <option value="project">By project</option><option value="status">By status</option><option value="person">By assignee</option>
        </optgroup>
      </select>
      <div className="tl-controls">
        <button type="button" aria-label="Zoom out" disabled={!zoom} onClick={() => magnify(-1)}>−</button>
        <button type="button" aria-label="Reset zoom" onClick={() => magnify(2 - zoom)}>{scales[zoom]}%</button>
        <button type="button" aria-label="Zoom in" disabled={zoom === scales.length - 1} onClick={() => magnify(1)}>+</button>
      </div>
      {!!projects.length && <button type="button" className="tl-export" disabled={busy} title="Download the project timeline, including unscheduled tasks" onClick={() => project ? void download(project) : setChoosing(true)}>
        <Icon name="download" className="size-4" />{busy ? "Preparing…" : "Download PDF"}
      </button>}
      {choosing && <Modal title="Download project timeline" onClose={() => setChoosing(false)}>
        {() => <div className="space-y-2">
          <p className="text-sm text-muted">Choose a project to download its timeline, including unscheduled tasks.</p>
          {projects.map(p => <button type="button" key={p.id} disabled={busy} className="btn-quiet w-full" onClick={() => void download(p)}><Icon name="download" />{p.name}</button>)}
        </div>}
      </Modal>}
      {!!missing.length && <button className="tl-missing" type="button" onClick={() => showUnscheduled(true)}>Unscheduled ({missing.length})</button>}
    </div>
    {hasLanes ? <div className="tl-scroll" ref={scroller} role="region" aria-label="Schedule by date" tabIndex={0}
      onScroll={e => { const offset = e.currentTarget.scrollLeft; setViewport(v => v.offset === offset ? v : { ...v, offset }); }}>
      <div className="tl-grid" style={{"--day": step + "px", "--axis": totalWidth + "px"} as CSSProperties}>
        <div className="tl-head">
          <div className="tl-label" ref={heading}>{names[group]}</div>
          <TimelineAxis step={step} start={start} end={end} today={now} {...viewport} />
        </div>
        <div className="tl-current" aria-hidden="true" style={{left: `calc(var(--lane) + ${(now - start + .5) * step}px)`}} />
        {lanes.map(({ id, name, items, due }) => {
          const closed = folded.includes(id);
          const { placed, rows } = pack(items.map(bar => ({
            ...bar, left: (bar.first - start) * step + (bar.range ? 2 : step / 2),
            width: Math.max(bar.range ? (bar.last - bar.first + 1) * step - 4 : 0, Math.min(266, Math.max(176, ("task" in bar ? bar.task : bar.event).title.length * 4 + 116))),
          })));
          return <div className="tl-group" key={id}>
            <div className="tl-label">
              {items.length ? <button type="button" aria-expanded={!closed} onClick={() => setFolded(closed ? folded.filter(x => x !== id) : [...folded, id])}>
                <Icon name={closed ? "forward" : "down"} className="size-4 shrink-0" /><span>{name} <small>{items.length}</small></span>
              </button> : name}
            </div>
            <div className="tl-track" style={{minHeight: closed ? 48 : 14 + 49 * (rows + Number(!!due))}}>
              {!closed && placed.map(bar => "event" in bar
                ? <TimelineEventBar key={bar.event.id} bar={bar} projectName={data.projects.find(p => p.id === bar.event.projectId)?.name} preview={setPreviewId} />
                : <TimelineBar key={bar.task.id} bar={bar} person={memberName(data,bar.task.assignee_id)} today={today} open={setSelection} step={step} canEdit={canEdit}
                description={[statusLabel(bar.task.status), memberName(data, bar.task.assignee_id), data.projects.find(p => p.id === bar.task.project_id)?.name].filter(Boolean).join(" · ")} />)}
              {!closed && due && <div className="tl-deadline" style={{left: (dayNumber(due.date) - start + .5) * step, top: rows * 49 + 17}}>{due.title} · {label(dayNumber(due.date))}</div>}
            </div>
          </div>;
        })}
      </div>
    </div> : <p className="p-8 text-center text-sm text-muted">{missing.length ? "Open Unscheduled and select a task to set a start or due date." : "Add a task with a start or due date to see it on the timeline."}</p>}
    {!!lanes.length && <div className="tl-foot">{canEdit ? "Select a task to edit it, or drag it to review new dates." : "Select a task to view its details."}</div>}
    {unscheduled && <Modal title="Unscheduled tasks" onClose={() => showUnscheduled(false)}>{() =>
      <div className="divide-y divide-line">{missing.map(task =>
        <button className="block w-full py-3 text-left hover:text-accent" type="button" key={task.id} onClick={() => {showUnscheduled(false); setSelection({id:task.id});}}>
          {task.title}<span className="block text-sm text-muted">{taskCategory(task)} · {data.projects.find(p => p.id === task.project_id)?.name} · {statusLabel(task.status)}</span>
        </button>)}</div>}
    </Modal>}
    {preview && <FilePreview key={preview.id} file={preview} onClose={() => setPreviewId(null)} />}
    {selection && <TaskPanel taskId={selection.id} proposedDates={selection.dates} onClose={() => setSelection(null)} />}
  </section>;
}
