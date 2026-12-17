"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { bodyText, formatDate, images, newBody, paragraphs, PRIORITIES, priorityLabel, STATUSES, ticketBody, ticketDocument, type Task } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { CopyButton, Empty, Field, Modal, PageTools, PageTransition } from "@/components/ui";
import { Icon } from "@/components/icons";
import { downloadBlob } from "@/lib/download";
import { Writing, type WritingHandle } from "@/components/Writing";

export default function TicketPage() {
  const { id } = useParams<{ id: string }>();
  const { data } = useWorkspace();
  const ticket = data.tasks.find((t) => t.id === id);
  return (
    <PageTransition>
      {ticket ? <Detail key={ticket.id} ticket={ticket} />
        : <Empty icon="tickets">This ticket was not found. <Link className="font-semibold text-accent underline" href="/tickets" transitionTypes={["nav-back"]}>Back to tickets</Link></Empty>}
    </PageTransition>
  );
}

// Embedded browsers can report a wider frame viewport than the visible dialog.
function TicketPreview({ html }: { html: string }) {
  const [width, setWidth] = useState(0);
  const measure = useCallback((frame: HTMLIFrameElement | null) => {
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  const preview = width ? html.replace("</style>", `body{max-width:${width}px}</style>`) : "";
  return <iframe ref={measure} sandbox="" referrerPolicy="no-referrer" className="h-[48dvh] w-full rounded border border-line bg-white" title="Ticket export preview" srcDoc={preview} />;
}

function Detail({ ticket }: { ticket: Task }) {
  const { data, update, fail, canEdit } = useWorkspace();
  const [title, setTitle] = useState(ticket.title);
  const [moving, setMoving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [preview, setPreview] = useState<{ blob: Blob; name: string; html: string; count: number; remote: boolean } | null>(null);
  const [sideBySide, setSideBySide] = useState(true);
  const [notice, setNotice] = useState("");
  const writing = useRef<WritingHandle>(null);
  const project = data.projects.find((p) => p.id === ticket.project_id);
  const page = data.pages.find((p) => p.task_id === ticket.id && p.kind === "ticket");
  const set = (patch: Partial<Task>) => void update("tasks", ticket.id, patch);
  const rename = () => {
    const next = title.trim();
    if (!next) setTitle(ticket.title);
    else if (next !== ticket.title) set({ title: next });
  };

  function handoff() {
    return ticketDocument(data, ticket, writing.current!.body());
  }
  async function prepare() {
    setDownloading(true);
    setNotice("");
    try {
      const body = handoff();
      const shots = images(body.doc);
      if (shots.some(i => !i.src)) throw new Error("A screenshot could not be included. Reinsert the image and try again.");
      const { exportBody } = await import("@cohivra/editor");
      const file = await exportBody(body, ticket.title, "html");
      // The leading metadata table is six columns wide. Reflow its two rows into label/value pairs on phones.
      const html = (await file.blob.text()).replace("</style>", `
        @media (max-width:38rem) {
          main { padding:1rem; overflow-wrap:anywhere }
          h1 { font-size:1.35rem }
          main > h1 + .scroll tbody {
            display:grid; grid-template-columns:7rem 1fr;
            grid-template-rows:repeat(6,auto); grid-auto-flow:column;
          }
          main > h1 + .scroll tr { display:contents }
        }
      </style>`);
      const blob = new Blob([html],{type:file.blob.type});
      setPreview({ blob, name:file.name, html, count:shots.length, remote:shots.some(i => !i.src.startsWith("data:")) });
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
      <PageTools>
        <header className="mb-2">
          <Link href="/tickets" transitionTypes={["nav-back"]} className="pressable -ml-1.5 inline-flex min-h-11 items-center gap-0.5 pr-2 text-[0.9375rem] font-medium text-accent md:min-h-8"><Icon name="back" />QA tickets</Link>
          <h1>{ticket.title}</h1>
          {notice && <p role="status" className="mt-1 text-sm text-muted">{notice}</p>}
        </header>
      </PageTools>
      <div className="grid items-start gap-5 lg:-mb-7 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <section className="ticket-writing min-w-0 lg:[--ce-height:max(26rem,calc(100dvh-16rem))] lg:[&_.ce-scroll]:overscroll-y-contain" data-beside={sideBySide} aria-label="Issue details and requested changes">
          <Writing handle={writing} page={page} draftKey={`ticket-${ticket.id}`} title={ticket.title} isTicket noDownloadButton
            heading={<h2>Issue and requested fix</h2>}
            actions={<>
              <button type="button" className="btn-quiet image-layout" aria-pressed={sideBySide} onClick={() => setSideBySide(v => !v)}>Side by side</button>
              <CopyButton label="Copy text only" text={() => bodyText(handoff())} onError={fail} />
              <button type="button" className="btn-primary" disabled={downloading} onClick={() => void prepare()}>{downloading ? "Preparing…" : "Export ticket"}</button>
            </>}
            placeholder="Describe the issue and the fix you want. Paste or insert a screenshot."
            seed={() => (ticket.description.trim() ? newBody(paragraphs(ticket.description)) : ticketBody())}
            create={() => ({ title: ticket.title, kind: "ticket", project_id: ticket.project_id, task_id: ticket.id, created_by: data.userId })}
            whole={(body) => ticketDocument(data, ticket, body)} />
        </section>
        <aside aria-label="Ticket fields" className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-3 lg:sticky lg:grid-cols-1 lg:[&_.field]:min-h-8 lg:[&_.field]:px-2.5 lg:[&_.field]:py-1 lg:[&_.field]:text-sm">
          <div className="col-span-full"><Field label="Title"><input className="field" readOnly={!canEdit} spellCheck={canEdit} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></Field></div>
          <Field label="Project">
            <select className="field" disabled={!canEdit || moving || !data.projects.length} value={ticket.project_id} onChange={(e) => void move(e.target.value)}>
              {!project && <option value={ticket.project_id} disabled>Project unavailable</option>}
              {data.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          <Field label="Priority"><select className="field" disabled={!canEdit} value={ticket.priority} onChange={(e) => set({ priority: e.target.value as Task["priority"] })}>{PRIORITIES.map((p) => <option key={p} value={p}>{priorityLabel(p)}</option>)}</select></Field>
          <Field label="Status"><select className="field" disabled={!canEdit} value={ticket.status} onChange={(e) => set({ status: e.target.value as Task["status"] })}>{STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
          <Field label="Assigned to"><select className="field" disabled={!canEdit} value={ticket.assignee_id ?? ""} onChange={(e) => set({ assignee_id: e.target.value || null })}><option value="">Unassigned</option>{data.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}</select></Field>
          <dl>
            <dt className="eyebrow mb-1.5 px-1">Created on</dt>
            <dd className="field"><time dateTime={ticket.created_at}>{formatDate(ticket.created_at)}</time></dd>
          </dl>
          <Field label="Due date"><input className="field" type="date" disabled={!canEdit} value={ticket.due_date ?? ""} onChange={(e) => set({ due_date: e.target.value || null })} /></Field>
          <div className="col-span-full">
            <button type="button" className="btn-quiet w-full" onClick={() => void writing.current?.download()}><Icon name="download" className="size-4" />Other formats</button>
            <p className="mt-2 text-xs text-muted">Export ticket includes screenshots. Plain text and Copy text only omit images.</p>
          </div>
        </aside>
      </div>
      {preview && <Modal title="Export ticket" onClose={() => setPreview(null)}>
        {close => <>
          <p className="mb-3 text-sm" role="status">{preview.count ? `${preview.count} screenshot${preview.count === 1 ? "" : "s"} ${preview.remote ? "included. Linked images need internet access." : "embedded with the ticket text."}` : "Text only. No screenshots in this ticket."} Review the details and any comments before sharing.</p>
          <TicketPreview html={preview.html} />
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button className="btn-quiet" onClick={close}>Back to editor</button>
            <button className="btn-primary" onClick={() => { downloadBlob(preview.name, preview.blob); setNotice("Download requested. Share the HTML file with the reviewer."); close(); }}>Download HTML</button>
          </div>
        </>}
      </Modal>}
    </>
  );
}
