import { Link, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { SEVERITIES, formatDate, imageInfo, imageSize, memberName, newBody, paragraphs, STATUSES, statusLabel, ticketBody, ticketDocument, type RichNode, type Task } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { EditorBar, Empty, Field, Modal, PageTools, PageTransition, PrioritySelect, PriorityTag } from "@/components/ui";
import { Icon } from "@/components/icons";
import { downloadBlob } from "@/lib/download";
import { printBody, Writing, type WritingHandle } from "@/components/Writing";
import { NewTicket } from "@/components/CreationForms";

export default function TicketPage() {
  const { id = "" } = useParams<"id">();
  const { data } = useWorkspace();
  const ticket = data.tasks.find((t) => t.id === id);
  return (
    <PageTransition>
      {ticket ? <Detail key={ticket.id} ticket={ticket} />
        : <Empty icon="tickets">This ticket was not found. <Link className="font-semibold text-accent underline" to="/tickets">Back to tickets</Link></Empty>}
    </PageTransition>
  );
}

// The PDF writer embeds PNG and JPEG. Convert linked images and other supported
// formats first so a screenshot can never silently become a text placeholder.
async function embedScreenshots(node: RichNode): Promise<RichNode> {
  if (node.type !== "image") {
    return node.content ? { ...node, content: await Promise.all(node.content.map(embedScreenshots)) } : node;
  }
  const { src } = imageInfo(node);
  if (imageSize(src)) return node;
  if (src) {
    try {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.referrerPolicy = "no-referrer";
      image.src = src;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d")!.drawImage(image, 0, 0);
      const png = canvas.toDataURL("image/png");
      if (imageSize(png)) return { ...node, attrs: { ...node.attrs, src: png } };
    } catch {
      // Report a single actionable error for unavailable or unreadable images.
    }
  }
  throw new Error("A screenshot couldn’t be included in the PDF. Paste it into the ticket again and retry.");
}

function Detail({ ticket }: { ticket: Task }) {
  const { data, update, fail, canEdit, qualityEnabled } = useWorkspace();
  const [title, setTitle] = useState(ticket.title);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [moving, setMoving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [sideBySide, setSideBySide] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const writing = useRef<WritingHandle>(null);
  const project = data.projects.find((p) => p.id === ticket.project_id);
  const page = data.pages.find((p) => p.task_id === ticket.id && p.kind === "ticket");
  const openDetails = () => {
    setTitle(ticket.title);
    setDetailsOpen(true);
  };
  const set = (patch: Partial<Task>) => void update("tasks", ticket.id, patch);
  const rename = () => {
    const next = title.trim();
    if (!next) setTitle(ticket.title);
    else if (next !== ticket.title) set({ title: next });
  };

  async function downloadPdf() {
    setDownloading(true);
    setNotice("");
    try {
      const body = ticketDocument(data, ticket, writing.current!.body());
      const { exportBody } = await import("@cohivra/editor");
      const file = await exportBody({ ...body, doc: await embedScreenshots(body.doc) }, ticket.title, "pdf");
      downloadBlob(file.name, file.blob);
      setNotice(`PDF download started · ${file.name}`);
    } catch (err) { fail(err); }
    finally { setDownloading(false); }
  }

  async function move(projectId: string) {
    if (projectId === ticket.project_id) return;
    setMoving(true);
    await update("tasks", ticket.id, { project_id: projectId });
    setMoving(false);
  }

  return (
    <>
      <section className="ticket-writing min-w-0 lg:-mb-7" data-beside={sideBySide} aria-label="QA ticket">
        <PageTools>
          <EditorBar href="/tickets" label="QA tickets" />
        </PageTools>
        <Writing handle={writing} page={page} draftKey={`ticket-${ticket.id}`} title={ticket.title}
          file={{ label: "QA ticket", openHref: "/tickets", create: () => setCreating(true), info: openDetails, pictureLayout: { beside: sideBySide, toggle: () => setSideBySide(v => !v) } }}
          ticketTools={{
            print: () => printBody(ticketDocument(data, ticket, writing.current!.body()), ticket.title),
            download: downloadPdf, busy: downloading || moving, notice: downloading ? "Preparing PDF…" : notice,
          }}
          pageHeader={<>
            <div className="ticket-page-title">
              <h1>{ticket.title}</h1>
              <button type="button" aria-label="Ticket details" title="Ticket details" aria-haspopup="dialog" onClick={openDetails}>
                <Icon name="settings" className="size-4" />{canEdit ? "Edit details" : "Details"}
              </button>
            </div>
            <dl className="ticket-page-fields">
              <div><dt>Project</dt><dd>{project?.name ?? "Project unavailable"}</dd></div>
              {ticket.severity && <div><dt>Severity</dt><dd>{ticket.severity}</dd></div>}
              {ticket.retested_by && <div><dt>Retested by</dt><dd>{memberName(data,ticket.retested_by)}</dd></div>}
              <div><dt>Priority</dt><dd><PriorityTag priority={ticket.priority} /></dd></div>
              <div><dt>Status</dt><dd>{statusLabel(ticket.status)}</dd></div>
              <div><dt>Assigned to</dt><dd>{ticket.assignee_id ? memberName(data, ticket.assignee_id) : "Unassigned"}</dd></div>
              <div><dt>Created on</dt><dd>{formatDate(ticket.created_at)}</dd></div>
              <div><dt>Due date</dt><dd>{ticket.due_date ? formatDate(ticket.due_date + "T00:00:00") : "No due date"}</dd></div>
            </dl>
            <h2>Issue and requested fix</h2>
          </>}
          placeholder="Describe the issue and the fix you want. Paste or insert a screenshot."
          seed={() => (ticket.description.trim() ? newBody(paragraphs(ticket.description)) : ticketBody())}
          create={() => ({ title: ticket.title, kind: "ticket", project_id: ticket.project_id, task_id: ticket.id, created_by: data.userId })} />
      </section>
      {creating && <NewTicket projectId={ticket.project_id} onClose={() => setCreating(false)} />}
      {detailsOpen && <Modal title="Ticket details" onClose={() => setDetailsOpen(false)}>
        {() => <div className="grid gap-3 sm:grid-cols-2">
          <div className="col-span-full"><Field label="Title"><input className="field" readOnly={!canEdit} spellCheck={canEdit} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></Field></div>
          <Field label="Project">
            <select className="field" disabled={!canEdit || moving || !data.projects.length} value={ticket.project_id} onChange={(e) => void move(e.target.value)}>
              {!project && <option value={ticket.project_id} disabled>Project unavailable</option>}
              {data.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          {qualityEnabled && ticket.status !== "done" && <Field label="Blocked by (clear to unblock)"><input className="field" maxLength={500} disabled={!canEdit} key={ticket.blocked_reason} defaultValue={ticket.blocked_reason ?? ""} onBlur={e => { const reason = e.target.value.trim() || null; if (reason !== (ticket.blocked_reason ?? null)) set({ blocked_reason: reason }); }} /></Field>}
          {qualityEnabled && <Field label="Severity"><select className="field" disabled={!canEdit} value={ticket.severity ?? ""} onChange={e => set({ severity: (e.target.value || null) as Task["severity"] })}>
            <option value="">Unset</option>{SEVERITIES.map(level => <option key={level}>{level}</option>)}
          </select></Field>}
          <Field label="Priority"><PrioritySelect disabled={!canEdit} value={ticket.priority} onChange={priority => set({ priority })} /></Field>
          <Field label="Status"><select className="field" disabled={!canEdit} value={ticket.status} onChange={(e) => set({ status: e.target.value as Task["status"] })}>{STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
          <Field label="Assigned to"><select className="field" disabled={!canEdit} value={ticket.assignee_id ?? ""} onChange={(e) => set({ assignee_id: e.target.value || null })}><option value="">Unassigned</option>{data.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}</select></Field>
          <dl>
            <dt className="eyebrow mb-1.5 px-1">Created on</dt>
            <dd className="field"><time dateTime={ticket.created_at}>{formatDate(ticket.created_at)}</time></dd>
          </dl>
          <Field label="Due date"><input className="field" type="date" disabled={!canEdit} value={ticket.due_date ?? ""} onChange={(e) => set({ due_date: e.target.value || null })} /></Field>
        </div>}
      </Modal>}
    </>
  );
}
