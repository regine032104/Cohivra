"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  actionItems, actionRows, agendaBody, attendanceRows, bodyText, formatDateTime, meetingSources, memberName, momPrompt,
  newBody, notesBody, projectKey, type PageBody, syncActions, toCsv, type ActionItem, type Meeting, type Page, type PageKind,
} from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { minutesBody, minutesExport } from "@/lib/meetingMinutes";
import { downloadBlob } from "@/lib/download";
import { downloadSharePage } from "@/lib/share";
import { Icon } from "./icons";
import { PageTools, CopyButton, EditorBar, Field, Modal } from "./ui";
import { Writing, type WritingHandle } from "./Writing";

const find = (pages: Page[], meetingId: string, kind: PageKind) => pages.find((p) => p.meeting_id === meetingId && p.kind === kind);

const filing = (meeting: Meeting, kind: PageKind, label: string, userId: string) => ({ title: `${label}: ${meeting.title}`, kind, project_id: meeting.project_id, meeting_id: meeting.id, created_by: userId });

function meetingFile(meeting: Meeting, label: string, close?: () => void) {
  return {
    label,
    openHref: meeting.project_id ? `/meetings?project=${meeting.project_id}` : "/meetings",
    closeHref: `/meetings/${meeting.id}`, close,
  };
}

export function Agenda({ meeting, onClose }: { meeting: Meeting; onClose: () => void }) {
  const { data } = useWorkspace();
  const page = find(data.pages, meeting.id, "agenda");
  return (
    <Writing page={page} file={meetingFile(meeting, "Agenda", onClose)} draftKey={`agenda-${meeting.id}`} title={`Agenda: ${meeting.title}`}
      seed={() => agendaBody(data, meeting)} create={() => filing(meeting, "agenda", "Agenda", data.userId)}
      placeholder="List what will be discussed. Add screenshots or tables where they help." />
  );
}

export function Notes({ meeting, onClose }: { meeting: Meeting; onClose: () => void }) {
  const { data } = useWorkspace();
  const page = find(data.pages, meeting.id, "meeting_notes");
  return (
    <Writing page={page} file={meetingFile(meeting, "Meeting notes", onClose)} draftKey={`notes-${meeting.id}`} title={`Meeting notes: ${meeting.title}`}
      seed={() => notesBody(meeting)} create={() => filing(meeting, "meeting_notes", "Notes", data.userId)}
      placeholder="Write what is said and decided." />
  );
}

export function Minutes({ meeting, document }: { meeting: Meeting; document?: Page }) {
  const { data, store, insert, update, fail, canEdit } = useWorkspace();
  const writing = useRef<WritingHandle>(null);
  const [review, setReview] = useState<ActionItem[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [showTasks, setShowTasks] = useState(false);
  const page = document ?? find(data.pages, meeting.id, "mom");
  const approved = !!meeting.approved_at;
  const title = page?.title ?? `Minutes: ${meeting.title}`;
  const linked = data.tasks.filter(t => t.meeting_id === meeting.id);
  const [initial, setInitial] = useState<PageBody | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [draftKey] = useState(() => page?.id ?? `minutes-${meeting.id}`);
  const [more, setMore] = useState(false);

  // Only the first edit or an explicit save files this draft under the meeting.
  useEffect(() => {
    if (page || initial || !canEdit || loadFailed) return;
    let active = true;
    meetingSources(store, data.pages, meeting.id).then(sources => {
      if (active) setInitial(minutesBody(data, meeting, sources));
    }).catch(error => {
      if (active) { setLoadFailed(true); fail(error); }
    });
    return () => { active = false; };
  }, [page, initial, canEdit, loadFailed, store, data, meeting, fail]);

  async function persist() {
    const editor = writing.current;
    if (!editor || !(await editor.save(!page)) || editor.hasUnsavedChanges()) {
      setNote("Couldn’t save the minutes. Check your changes and try again.");
      return false;
    }
    setNote("");
    return true;
  }
  async function linkProject(projectId:string) {
    if (!canEdit || approved || busy || !writing.current) return;
    setBusy(true);
    try {
      const saved = await writing.current.save(!page);
      if (!saved || writing.current.hasUnsavedChanges()) {
        setNote("Save your changes before linking a project.");
        return;
      }
      const project_id = projectId || null;
      if (meeting.project_id !== project_id && !await update("meetings",meeting.id,{project_id})) return;
      if (!await update("pages",saved.id,{project_id})) {
        setNote("The meeting was updated. Retry to link its minutes.");
        return;
      }
      setMore(false);
      setNote(project_id ? "Meeting and minutes linked to the project." : "Project link removed.");
    } finally {setBusy(false);}
  }
  async function rebuild() {
    if (!window.confirm("Write the minutes again from the latest details, notes and action items? What is here now is kept in Versions.")) return;
    try {
      const previous = writing.current!.body().doc;
      await writing.current!.replace(minutesBody(data, meeting, { ...await meetingSources(store, data.pages, meeting.id), previous }));
    } catch (e) { fail(e); }
  }
  const destination = meeting.project_id ?? page?.project_id ?? data.projects[0]?.id;
  function reviewTasks() {
    if (!writing.current) return;
    const items = actionItems(writing.current.body().doc, data.members);
    const { create, finish } = syncActions(items, linked);
    if (!items.length) return setNote("Under the Action items heading, add a bullet or checklist item for each task.");
    if (!create.length && !finish.length) return setNote("These action items are already linked. No tasks changed.");
    setNote("");
    setReview([...create, ...finish.map(t => ({ title:t.title, done:true, assignee:t.assignee_id, due:t.due_date }))]);
  }
  async function makeTasks() {
    if (!review || busy || !canEdit || !writing.current) return;
    setBusy(true);
    try {
      await writing.current.save();
      if (writing.current.hasUnsavedChanges()) {
        setNote("Save the minutes before creating tasks. Check your changes and try again.");
        return;
      }
      const { create: fresh, finish } = syncActions(review, linked);
      const projectId = fresh.length ? destination ?? (await insert("projects", { name: "General", key: projectKey("General", []) }))?.id : "";
      let added = 0;
      for (const item of fresh) {
        if (!projectId || !(await insert("tasks", { title: item.title, project_id: projectId, meeting_id: meeting.id, assignee_id: item.assignee, due_date: item.due, status: item.done ? "done" : "todo" }))) {
          setNote("Could not add every task. Check the linked tasks and try again.");
          return;
        }
        added++;
      }
      for (const task of finish) if (!(await update("tasks", task.id, { status: "done" }))) {
        setNote("Could not update every task. Review the linked tasks and try again.");
        return;
      }
      setNote(`${added} ${added === 1 ? "task" : "tasks"} added${finish.length ? `, ${finish.length} marked done` : ""}.`);
    } catch (err) { fail(err); }
    finally { setBusy(false); setReview(null); }
  }
  const approve = async () => {
    if (!(await persist())) return;
    await update("meetings", meeting.id, approved ? { approved_at: null, approved_by: null } : { has_mom: true, approved_at: new Date().toISOString(), approved_by: data.userId });
  };
  const csv = (name: string, rows: string[][]) => downloadBlob(`${name}.csv`, new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  async function share() {
    if (!(await persist())) return;
    await downloadSharePage(await store.load(), store, { projects: [], meetings: [meeting.id] }, meeting.title);
  }
  const prompt = () => {
    const written = writing.current ? bodyText(writing.current.body()) : "";
    return momPrompt(data, meeting, written || [meeting.agenda, meeting.minutes, meeting.decisions].filter(Boolean).join("\n\n"));
  };

  const ready = !!page || (!!initial && canEdit);
  return (
    <div>
      <PageTools>
        <EditorBar href={meeting.project_id ? `/meetings?project=${meeting.project_id}` : "/meetings"} label="Meetings">
          {approved && <span className="text-sm text-muted">Approved by {memberName(data, meeting.approved_by ?? null)} · {formatDateTime(meeting.approved_at!)}</span>}
          {linked.length > 0 && <button type="button" className="btn-quiet" onClick={() => setShowTasks(true)}>Linked tasks ({linked.length})</button>}
          <Link className="btn-quiet" href={`/meetings/${meeting.id}`}>Meeting details</Link>
          {ready && <button type="button" className="btn-quiet" aria-haspopup="dialog" onClick={() => setMore(true)}>More <Icon name="down" className="size-4" /></button>}
          {ready && canEdit && !page && <button type="button" className="btn-quiet" onClick={() => void persist()}>Save minutes</button>}
          {ready && canEdit && <button type="button" className="btn-primary" disabled={busy} onClick={reviewTasks}>Review action items</button>}
        </EditorBar>
        {note && <p role="status" className="mb-2 rounded-lg bg-accent-soft px-3 py-2 text-sm">{note}</p>}
      </PageTools>
      {!ready && <div role="status">{!canEdit ? "No minutes have been written." : loadFailed ?
        <button className="btn-quiet" onClick={() => setLoadFailed(false)}>Retry loading agenda and notes</button> : "Loading agenda and notes…"}</div>}
      {review && canEdit && <Modal title="Review action items" onClose={() => setReview(null)}>
        {close => <form onSubmit={event => { event.preventDefault(); void makeTasks(); }}>
          <p className="text-sm text-muted">Project · {data.projects.find(p => p.id === destination)?.name ?? "General (new project)"}</p>
          {review.map((item,i) => {
            const existing = syncActions([item],linked).finish.length > 0;
            function change(patch: Partial<ActionItem>) {
              setReview(current => current && current.map((entry,j) => i === j ? {...entry,...patch} : entry));
            }
            return <fieldset key={i} disabled={busy} className="my-4 border-b border-line pb-4">
              <legend className="mb-2 font-semibold wrap-anywhere">{item.title}</legend>
              {existing ? <p>Mark linked task done</p> : <>
                {item.done && <p className="text-sm text-muted">Create as done</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Assigned to"><select className="field" value={item.assignee ?? ""} onChange={e => change({assignee:e.target.value || null})}>
                    <option value="">Unassigned</option>
                    {data.members.map(m => <option key={m.id} value={m.user_id}>{m.full_name}</option>)}
                  </select></Field>
                  <Field label="Due date"><input type="date" className="field" value={item.due ?? ""} onChange={e => change({due:e.target.value || null})} /></Field>
                </div>
              </>}
            </fieldset>;
          })}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-quiet" disabled={busy} onClick={close}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : syncActions(review,linked).finish.length ? "Apply task changes" : "Create tasks"}</button>
          </div>
        </form>}
      </Modal>}
      {ready && more && <Modal title="Minutes options" onClose={() => setMore(false)}>
        {close => <div className="grid gap-2 sm:grid-cols-2">
          {canEdit && !approved && <form className="flex flex-wrap items-end gap-2 border-b border-line pb-3 sm:col-span-2"
            onSubmit={e=>{e.preventDefault();void linkProject(String(new FormData(e.currentTarget).get("project") ?? ""));}}>
            <div className="min-w-0 flex-1"><Field label="Project for meeting and minutes">
              <select className="field" name="project" defaultValue={meeting.project_id ?? page?.project_id ?? ""}>
                <option value="">No project</option>
                {data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field></div>
            <button className="btn-primary" disabled={busy}>Save project link</button>
          </form>}
          {page && canEdit && <button type="button" className="btn-quiet" onClick={() => { close(); void approve(); }}>{approved ? "Reopen to edit" : "Approve minutes"}</button>}
          {!page && canEdit && <button type="button" className="btn-quiet" onClick={() => {
            if (!writing.current || writing.current.hasUnsavedChanges()) return;
            close();
            void writing.current.replace(newBody());
          }}>Create blank minutes</button>}
          <CopyButton label="Copy text" text={() => bodyText(writing.current!.body())} onError={fail} />
          <CopyButton label="Copy AI prompt" text={prompt} onError={fail} />
          <button type="button" className="btn-quiet" onClick={() => csv("action-items", actionRows(data, meeting.id))}>Tasks (CSV)</button>
          <button type="button" className="btn-quiet" onClick={() => csv("attendance", attendanceRows(data, meeting))}>Attendance (CSV)</button>
          {page && <button type="button" className="btn-quiet" onClick={() => void share().catch(fail)}>Export view-only page</button>}
          {canEdit && !approved && <button type="button" className="btn-quiet" onClick={() => { close(); void rebuild(); }}>Rebuild from meeting</button>}
        </div>}
      </Modal>}
      {ready && <Writing handle={writing} page={page} file={meetingFile(meeting, "Meeting minutes")} locked={approved} lockedLabel="Approved" draftKey={draftKey} title={title}
        minutesExport={body=>minutesExport(body,actionRows(data,meeting.id))}
        seed={() => initial ?? newBody()} create={() => filing(meeting, "mom", "Minutes", data.userId)}
        onSaved={() => { if (!meeting.has_mom) void update("meetings", meeting.id, { has_mom: true }); }}
      />}
      {showTasks && <Modal title="Linked tasks" onClose={() => setShowTasks(false)}>
        {() => <div>{linked.map(t => <Link className="studio-row" key={t.id} href={"/tasks/"+t.id}>
          <span>{t.title}<small className="block font-normal text-muted">{t.assignee_id ? memberName(data,t.assignee_id) : "Unassigned"} · {t.due_date ?? "No date"}{t.status === "done" && " · Done"}</small></span>
        </Link>)}</div>}
      </Modal>}
    </div>
  );
}
