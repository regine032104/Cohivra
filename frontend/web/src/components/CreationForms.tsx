import { activeProjects } from "@/lib/projectArchive";
import { usePhone } from "@/lib/usePhone";
import { workspaceDefaults } from "@/lib/workspaceDefaults";
import { useNavigate } from "react-router-dom";
import { useId, useState, type ReactNode } from "react";
import { QA_TEMPLATE, SEVERITIES, type Task, DUPLICATE_PROJECT_NAME, localDate, localZone, MEETING_MODES, type MeetingMode, memberName, priorityLabel, projectKey, projectNameTaken, STATUSES, statusLabel, type Priority, type TaskStatus } from "@cohivra/shared";
import { useScheduleMeeting, useWorkspace } from "@cohivra/shared/react";
import { fromLocalInput } from "@/lib/dates";
import { AddPerson } from "./AddPerson";
import { Attendees } from "./Attendees";
import { Icon } from "./icons";
import { Field, Modal, PrioritySelect } from "./ui";

function CreationDialog({ title, action, onClose, onSubmit, busy, disabled, error, children }: {
  title: string; action: string; onClose: () => void; onSubmit: (close: () => void) => Promise<void>;
  busy: boolean; disabled: boolean; error: string | null; children: ReactNode;
}) {
  const id = useId();
  return (
    <Modal title={title} onClose={onClose} footer={(close) => (
      <>
        {error && <p role="alert" className="mb-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-quiet" onClick={close}>Cancel</button>
          <button type="submit" form={id} className="btn-primary" disabled={busy || disabled}>{busy ? "Creating…" : action}</button>
        </div>
      </>
    )}>
      {(close) => (
        <form id={id} aria-busy={busy} onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !disabled) void onSubmit(close);
        }} className="space-y-4">
          {children}
        </form>
      )}
    </Modal>
  );
}

function Options({ label, summary, children }: { label: string; summary: string; children: ReactNode }) {
  return (
    <details className="group rounded-xl border border-line bg-sunken/30">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{label}</span>
          <span className="mt-0.5 block text-xs text-muted group-open:hidden">{summary}</span>
        </span>
        <Icon name="down" className="size-4 shrink-0 text-muted group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-3 pt-1 pb-3">{children}</div>
    </details>
  );
}

function PriorityField({ value, onChange }: { value: Priority; onChange: (value: Priority) => void }) {
  return <Field label="Priority"><PrioritySelect value={value} onChange={onChange} /></Field>;
}

function AssigneeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { data } = useWorkspace();
  return <Field label="Assigned to"><select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">Unassigned</option>
    {data.members.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name}</option>)}
  </select></Field>;
}

export function NewProject({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { data, insert, error, fail } = useWorkspace();
  const [name, setName] = useState("");
  const [description, setDescription] = useState(() => workspaceDefaults(data.workspace).projectTemplate);
  const [targetDate, setTargetDate] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(close: () => void) {
    if (projectNameTaken(data.projects, name)) {
      fail(new Error(DUPLICATE_PROJECT_NAME));
      return;
    }
    setBusy(true);
    const created = await insert("projects", {
      name: name.trim(), description: description.trim(), key: projectKey(name, data.projects.map((p) => p.key)),
      ...(targetDate ? { due_date: targetDate } : {}),
    });
    if (created) { onCreated(created.id); close(); }
    else setBusy(false);
  }

  return (
    <CreationDialog title="New project" action="Create project" onClose={onClose} onSubmit={submit} busy={busy} disabled={!name.trim()} error={error}>
      <Field label="Project name"><input autoFocus className="field" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Description"><textarea className="field min-h-24" placeholder="What is this project meant to accomplish?" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <div className="max-w-52"><Field label="Target date (optional)"><input type="date" className="field min-w-0" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></Field></div>
    </CreationDialog>
  );
}

export function NewTicket({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { data, insert, error, qualityEnabled } = useWorkspace();
  const navigate = useNavigate();
  const projects = activeProjects(data, projectId);
  const defaults = workspaceDefaults(data.workspace);
  const [form, setForm] = useState({
    title: "", details: defaults.ticketTemplate, severity: null as Task["severity"], project: projectId || projects[0]?.id || "", due: "", priority: defaults.ticketPriority, assignee: "",
  });
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    // A first ticket should not require setting up a project beforehand.
    if (!form.project && data.projects.length) { setBusy(false); return; }
    const project = form.project || (await insert("projects", { name: "General", key: projectKey("General", []) }))?.id;
    const ticket = project && (await insert("tasks", {
      title: form.title.trim(), description: form.details.trim(), project_id: project, type: "bug", ...(form.severity && { severity: form.severity }),
      priority: form.priority, assignee_id: form.assignee || null, due_date: form.due || null,
    }));
    if (ticket) navigate(`/tickets/${ticket.id}`);
    else setBusy(false);
  }

  return (
    <CreationDialog title="New ticket" action="Create ticket" onClose={onClose} onSubmit={submit} busy={busy} disabled={!form.title.trim() || (!form.project && data.projects.length > 0)} error={error}>
      <Field label="Ticket title"><input autoFocus className="field" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
      {!form.details.trim() && <button type="button" className="text-link" onClick={() => setForm({ ...form, details: QA_TEMPLATE })}>Use QA template</button>}
      <Field label="Issue details"><textarea className="field min-h-24" placeholder="What happened, and what should change?" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {projects.length > 0
          ? <Field label="Project"><select className="field min-w-0" value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></Field>
          : <p className="self-center text-sm text-muted">{data.projects.length ? "Create or restore a project first." : "Your first ticket will go in a project named General."}</p>}
        <Field label="Due date"><input type="date" className="field min-w-0" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
      </div>
      {qualityEnabled && <Field label="Severity"><select className="field" value={form.severity ?? ""} onChange={e => setForm({ ...form, severity: (e.target.value || null) as Task["severity"] })}>
        <option value="">Unset</option>{SEVERITIES.map(level => <option key={level}>{level}</option>)}
      </select></Field>}
      <Options label="Assignment and priority" summary={`${form.assignee ? memberName(data, form.assignee) : "Unassigned"} · ${priorityLabel(form.priority)}`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <AssigneeField value={form.assignee} onChange={(assignee) => setForm({ ...form, assignee })} />
          <PriorityField value={form.priority} onChange={(priority) => setForm({ ...form, priority })} />
        </div>
      </Options>
    </CreationDialog>
  );
}

/** The next quarter hour, in the format a datetime-local input expects. */
function soon() {
  const d = new Date(Math.ceil(Date.now() / 900000) * 900000);
  return `${localDate(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function NewMeeting({ onClose, projectId, date }: { date?: string; onClose: () => void; projectId: string }) {
  const { data, error, fail } = useWorkspace();
  const { allowed, announce, setAnnounce, scheduleMeeting } = useScheduleMeeting();
  const phone = usePhone();
  const projects = activeProjects(data, phone ? undefined : projectId);
  const initialProject = phone && !projectId && projects.length === 1 ? projects[0].id : projectId;
  const navigate = useNavigate();
  const zone = localZone();
  const zoneLabel = useId();
  const [form, setForm] = useState(() => ({ title: "", when: date && date !== localDate() ? date + "T09:00" : soon(), duration: workspaceDefaults(data.workspace).duration, mode: "online" as MeetingMode, link: "", venue: "", agenda: workspaceDefaults(data.workspace).agenda, project: initialProject, attendees: [data.userId] }));
  const [busy, setBusy] = useState(false);

  async function submit() {
    const starts = new Date(form.when);
    if (!Number.isFinite(starts.getTime())) {
      fail(new Error("Enter a valid start date and time."));
      return;
    }
    const venue = form.mode === "online" ? "" : form.venue.trim();
    const link = form.mode === "in_person" ? "" : form.link.trim();
    if (link && (!URL.canParse(link) || !["https:", "http:"].includes(new URL(link).protocol))) {
      fail(new Error("Enter a meeting link starting with https:// or http://."));
      return;
    }
    setBusy(true);
    const created = await scheduleMeeting({
      title: form.title.trim(), starts_at: starts.toISOString(), duration_minutes: form.duration,
      location: venue, agenda: form.agenda.trim(), project_id: form.project || null, attendee_ids: form.attendees,
      time_zone: zone, organizer_id: data.userId,
      mode: form.mode, video_link: link,
    });
    if (created) navigate(`/meetings/${created.id}`);
    else setBusy(false);
  }

  const projectField = <Field label="Project">
    <select required={phone} className="field min-w-0" value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })}>
      <option value="" disabled={phone}>{phone ? "Select a project" : "No project"}</option>
      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  </Field>;
  return (
    <CreationDialog title="New meeting" action="Create meeting" onClose={onClose} onSubmit={submit} busy={busy} disabled={!form.title.trim()} error={error}>
      <Field label="Meeting title"><input autoFocus className="field" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
      {phone && projectField}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <Field label="Starts"><input className="field min-w-0" type="datetime-local" required aria-describedby={zoneLabel} value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} /></Field>
          <p id={zoneLabel} className="mt-1 px-1 text-xs text-muted">Time zone {zone.replaceAll("_", " ")}</p>
        </div>
        <Field label="Duration (minutes)"><input className="field" type="number" min={1} required value={form.duration || ""} onChange={(e) => setForm({ ...form, duration: Number(e.target.value) })} /></Field>
      </div>
      <Attendees compact value={form.attendees} onChange={(attendees) => setForm((f) => ({ ...f, attendees }))} />
      <div className={phone ? "" : "grid gap-3 sm:grid-cols-2"}>
          <Field label="Meeting type"><select className="field" value={form.mode} onChange={e=>setForm({...form,mode:e.target.value as MeetingMode})}>
            {MEETING_MODES.map(mode=><option key={mode.id} value={mode.id}>{mode.label}</option>)}
          </select></Field>
          {!phone && projectField}
      </div>
      {form.mode !== "online" && <Field label="Location"><input className="field" value={form.venue} onChange={e=>setForm({...form,venue:e.target.value})} /></Field>}
      {form.mode !== "in_person" && <Field label="Meeting link"><input type="url" placeholder="https://…" spellCheck={false} className="field" value={form.link} onChange={e=>setForm({...form,link:e.target.value})} /></Field>}
      <Field label="Agenda"><textarea className="field min-h-20" placeholder="Topics or decisions to cover" value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} /></Field>
      {allowed && <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="check" checked={announce} onChange={e => setAnnounce(e.target.checked)} />
        Announce the schedule and join details to the entire workspace
      </label>}
    </CreationDialog>
  );
}

export function NewTask({ projectId, status, priority, assigneeId, onClose, onCreated }: {
  projectId: string; status?: TaskStatus; priority?: Priority; assigneeId: string; onClose: () => void; onCreated?: (id: string) => void;
}) {
  const { data, insert, error } = useWorkspace();
  const defaults = workspaceDefaults(data.workspace);
  const [form, setForm] = useState({ title: "", details: defaults.taskTemplate, projectId, status: status ?? defaults.taskStatus, priority: priority ?? defaults.taskPriority, assigneeId, start: "", due: "" });
  const [busy, setBusy] = useState(false);

  async function submit(close: () => void) {
    setBusy(true);
    const created = await insert("tasks", {
      title: form.title.trim(), description: form.details.trim(), project_id: form.projectId, status: form.status,
      priority: form.priority, assignee_id: form.assigneeId || null, due_date: form.due || null,
      ...(form.start && { start_at: fromLocalInput(form.start) }),
    });
    if (created) {
      close();
      onCreated?.(created.id);
    } else setBusy(false);
  }

  return (
    <CreationDialog title="New task" action="Create task" onClose={onClose} onSubmit={submit} busy={busy} disabled={!form.title.trim() || !form.projectId} error={error}>
      <Field label="Task name"><input autoFocus className="field" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
      <Field label="Details"><textarea className="field min-h-20" placeholder="What should change and how will you verify it?" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} /></Field>
      <Field label="Project"><select required className="field min-w-0" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
        {activeProjects(data, projectId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Starts (optional)"><input type="datetime-local" className="field min-w-0" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></Field>
        <Field label="Due date"><input type="date" className="field min-w-0" min={form.start.slice(0, 10)} value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
      </div>
      <Options label="Assignment and status" summary={`${form.assigneeId ? memberName(data, form.assigneeId) : "Unassigned"} · ${statusLabel(form.status)} · ${priorityLabel(form.priority)}`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Status"><select className="field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}>
            {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select></Field>
          <PriorityField value={form.priority} onChange={(priority) => setForm({ ...form, priority })} />
        </div>
        <AssigneeField value={form.assigneeId} onChange={(assigneeId) => setForm({ ...form, assigneeId })} />
        <AddPerson compact onAddedMany={(ids) => setForm((f) => ({ ...f, assigneeId: ids[ids.length - 1] }))} />
      </Options>
    </CreationDialog>
  );
}
