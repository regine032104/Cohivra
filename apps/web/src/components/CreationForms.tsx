"use client";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { DUPLICATE_PROJECT_NAME, localDate, localZone, memberName, PRIORITIES, priorityLabel, projectKey, projectNameTaken, STATUSES, statusLabel, type Priority, type TaskStatus } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { AddPerson } from "./AddPerson";
import { Attendees } from "./Attendees";
import { Icon } from "./icons";
import { Field, Modal } from "./ui";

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
  return <Field label="Priority"><select className="field" value={value} onChange={(e) => onChange(e.target.value as Priority)}>
    {PRIORITIES.map((p) => <option key={p} value={p}>{priorityLabel(p)}</option>)}
  </select></Field>;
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
  const [description, setDescription] = useState("");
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
  const { data, insert, error } = useWorkspace();
  const router = useRouter();
  const [form, setForm] = useState({
    title: "", details: "", project: projectId || data.projects[0]?.id || "", due: "", priority: "medium" as Priority, assignee: "",
  });
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    // A first ticket should not require setting up a project beforehand.
    const project = form.project || data.projects[0]?.id || (await insert("projects", { name: "General", key: projectKey("General", []) }))?.id;
    const ticket = project && (await insert("tasks", {
      title: form.title.trim(), description: form.details.trim(), project_id: project, type: "bug",
      priority: form.priority, assignee_id: form.assignee || null, due_date: form.due || null,
    }));
    if (ticket) router.push(`/tickets/${ticket.id}`, { transitionTypes: ["nav-forward"] });
    else setBusy(false);
  }

  return (
    <CreationDialog title="New ticket" action="Create ticket" onClose={onClose} onSubmit={submit} busy={busy} disabled={!form.title.trim()} error={error}>
      <Field label="Ticket title"><input autoFocus className="field" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
      <Field label="Issue details"><textarea className="field min-h-24" placeholder="What happened, and what should change?" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {data.projects.length > 0
          ? <Field label="Project"><select className="field min-w-0" value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })}>
            {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></Field>
          : <p className="self-center text-sm text-muted">Your first ticket will go in a project named General.</p>}
        <Field label="Due date"><input type="date" className="field min-w-0" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
      </div>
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
  const { data, insert, error, fail } = useWorkspace();
  const router = useRouter();
  const zone = localZone();
  const zoneLabel = useId();
  const [form, setForm] = useState(() => ({ title: "", when: date && date !== localDate() ? date + "T09:00" : soon(), duration: 30, venue: "", agenda: "", project: projectId, attendees: [data.userId] }));
  const [busy, setBusy] = useState(false);

  async function submit() {
    const starts = new Date(form.when);
    if (!Number.isFinite(starts.getTime())) {
      fail(new Error("Enter a valid start date and time."));
      return;
    }
    const venue = form.venue.trim();
    let link = "";
    if (/^https?:/i.test(venue)) {
      try { link = new URL(venue).href; }
      catch { fail(new Error("Enter a valid video call link.")); return; }
    }
    setBusy(true);
    const created = await insert("meetings", {
      title: form.title.trim(), starts_at: starts.toISOString(), duration_minutes: form.duration,
      location: link ? "" : venue, agenda: form.agenda.trim(), project_id: form.project || null, attendee_ids: form.attendees,
      time_zone: zone, organizer_id: data.userId,
      ...(link ? { mode: "online", video_link: link } : venue ? { mode: "in_person" } : {}),
    });
    if (created) router.push(`/meetings/${created.id}`, { transitionTypes: ["nav-forward"] });
    else setBusy(false);
  }

  return (
    <CreationDialog title="New meeting" action="Create meeting" onClose={onClose} onSubmit={submit} busy={busy} disabled={!form.title.trim()} error={error}>
      <Field label="Meeting title"><input autoFocus className="field" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <Field label="Starts"><input className="field min-w-0" type="datetime-local" required aria-describedby={zoneLabel} value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} /></Field>
          <p id={zoneLabel} className="mt-1 px-1 text-xs text-muted">Time zone {zone.replaceAll("_", " ")}</p>
        </div>
        <Field label="Duration (minutes)"><input className="field" type="number" min={1} required value={form.duration || ""} onChange={(e) => setForm({ ...form, duration: Number(e.target.value) })} /></Field>
      </div>
      <Attendees compact value={form.attendees} onChange={(attendees) => setForm((f) => ({ ...f, attendees }))} />
      <Options label="Meeting details" summary={data.projects.find((p) => p.id === form.project)?.name ?? "Project, location, and agenda"}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Project"><select className="field min-w-0" value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })}>
            <option value="">No project</option>
            {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></Field>
          <Field label="Location or video link"><input className="field" placeholder="Meeting room or https://…" value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} /></Field>
        </div>
        <Field label="Agenda"><textarea className="field min-h-20" placeholder="Topics or decisions to cover" value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} /></Field>
      </Options>
    </CreationDialog>
  );
}

export function NewTask({ projectId, status, priority, assigneeId, onClose, onCreated }: {
  projectId: string; status: TaskStatus; priority: Priority; assigneeId: string; onClose: () => void; onCreated?: (id: string) => void;
}) {
  const { data, insert, error } = useWorkspace();
  const [form, setForm] = useState({ title: "", details: "", projectId, status, priority, assigneeId, due: "" });
  const [busy, setBusy] = useState(false);

  async function submit(close: () => void) {
    setBusy(true);
    const created = await insert("tasks", {
      title: form.title.trim(), description: form.details.trim(), project_id: form.projectId, status: form.status,
      priority: form.priority, assignee_id: form.assigneeId || null, due_date: form.due || null,
    });
    if (created) {
      close();
      onCreated?.(created.id);
    } else setBusy(false);
  }

  return (
    <CreationDialog title="New task" action="Create task" onClose={onClose} onSubmit={submit} busy={busy} disabled={!form.title.trim() || !form.projectId} error={error}>
      <Field label="Task name"><input autoFocus className="field" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
      <Field label="Details"><textarea className="field min-h-20" placeholder="What needs to be done?" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Project"><select required className="field min-w-0" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
          {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></Field>
        <Field label="Due date"><input type="date" className="field min-w-0" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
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
