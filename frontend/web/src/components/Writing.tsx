import { lazy, Suspense, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { formatDateTime, loadBody, parseBody, savePage, toHtml, type Draft, type Page, type PageBody, type PageVersion, type RichNode } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { DownloadDialog } from "./DownloadDialog";
import { EditorProofreading } from "./EditorProofreading";
import { Icon } from "./icons";
import { Modal } from "./ui";
import { EditorDesk, type FileContext, type ExportTools } from "./EditorDesk";

const RichEditor = lazy(() => import("@cohivra/editor").then(m => ({ default: m.RichEditor })));

export interface WritingHandle {
  /** What is on screen now, saved or not. */
  body(): PageBody;
  /** Saves now. Resolves to the saved document, or null if nothing exists yet. */
  save(keepVersion?: boolean): Promise<Page | null>;
  hasUnsavedChanges(): boolean;
  /** Forget unsaved changes, before deleting the document. */
  discard(): void;
  /** Puts other contents on screen; what was there is kept as a version. */
  replace(body: PageBody): Promise<void>;
  /** Adds blocks while leaving the current editor selection in place. */
  append(content: RichNode[]): boolean;
}

interface Props {
  /** The saved document, if one exists. */
  page?: Page;
  /** Starting contents when there is no document yet. */
  seed: () => PageBody;
  /** How to file a new document. It is only created once something is typed. */
  create: () => Draft<"pages">;
  /** Names the unsaved copy kept in case the browser closes. */
  draftKey: string;
  title: string;
  placeholder?: string;
  locked?: boolean;
  onSaved?: (body: PageBody, created: boolean) => void;
  handle?: Ref<WritingHandle>;
  pageHeader?: ReactNode;
  minutesExport?: (body: PageBody) => PageBody;
  sidePanel?: ReactNode;
  file: FileContext;
  meetingNote?: boolean;
  noteOptions?: () => void;
  ticketTools?: ExportTools;
  /** When set, Download and Print are switched off and this says why. */
  exportBlocked?: string;
  /** What the bar says while the document cannot be changed. */
  lockedLabel?: string;
  /** Lets the reader select words and comment on them, even while the text is locked. */
  commenter?: { id: string; name: string };
  /** Leaves out the Versions button. */
  noVersions?: boolean;
}

const draftName = (key: string) => `cohivra.draft.${key}`;
function readDraft(key: string): { at: string; body: string } | null {
  try { return JSON.parse(localStorage.getItem(draftName(key)) ?? "null"); } catch { return null; }
}
const keepDraft = (key: string, body: string | null) => {
  try {
    if (body === null) localStorage.removeItem(draftName(key));
    else localStorage.setItem(draftName(key), JSON.stringify({ at: new Date().toISOString(), body }));
  } catch { /* Large pictures can outgrow this spare copy; normal saving still happens. */ }
};

export function printBody(body: PageBody, title: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;";
  frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60_000); };
  frame.srcdoc = toHtml(body, title);
  document.body.append(frame);
}

/** A document that saves itself, keeps earlier versions and can be downloaded or printed. */
export function Writing({ meetingNote, noteOptions, page, seed, create, draftKey, title, placeholder, locked, onSaved, handle, pageHeader, minutesExport, sidePanel, file, ticketTools, exportBlocked, lockedLabel = "Locked", commenter, noVersions }: Props) {
  const isTicket = !!ticketTools;
  const { data, store, insert, update, fail, canEdit } = useWorkspace();
  const [opened, setOpened] = useState<{ key: number; body: PageBody } | null>(null);
  const [recoverable, setRecoverable] = useState<PageBody | null>(null);
  const [status, setStatus] = useState<"saved" | "typing" | "saving" | "failed">("saved");
  const [dialog, setDialog] = useState<"download" | "versions" | null>(null);
  const editable = canEdit && !locked;
  const appendToEditor = useRef<(content: RichNode[]) => boolean>(null);

  const live = useRef({ body: null as PageBody | null, saved: "", page, dirty: false, gone: false });
  const shownAt = useRef<string | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ create, insert, update, fail, onSaved, store, key: draftKey });
  useEffect(() => {
    latest.current = { create, insert, update, fail, onSaved, store, key: draftKey };
    if (page && (!live.current.page || page.updated_at >= live.current.page.updated_at)) live.current.page = page;
  });

  const save = useCallback((keepVersion = false): Promise<Page | null> => {
    const job = queue.current.then(async () => {
      const now = live.current;
      clearTimeout(timer.current);
      if (now.gone || !now.body || (!now.dirty && !keepVersion)) return now.page ?? null;
      const body = now.body;
      const text = JSON.stringify(body);
      now.dirty = false;
      setStatus("saving");
      try {
        const { store: at, insert: add, update: change, create: filing, key, onSaved: done } = latest.current;
        let target = now.page;
        const created = !target;
        if (!target) {
          target = (await add("pages", filing())) ?? undefined;
          if (!target) throw new Error("The document could not be created.");
          now.page = target;
        }
        const patch = await savePage(at, target, body, keepVersion);
        if (!(await change("pages", target.id, patch))) throw new Error("The document could not be saved.");
        now.page = { ...target, ...patch } as Page;
        now.saved = text;
        // Our own save is already on screen; only someone else's change should reload it.
        shownAt.current = patch.updated_at;
        if (!now.dirty) { keepDraft(key, null); setStatus("saved"); }
        done?.(body, created);
      } catch (error) {
        now.dirty = true;
        setStatus("failed");
        latest.current.fail(error instanceof Error && !/^(?:internal )?server error[.!]?$/i.test(error.message.trim())
          ? error : new Error("Changes could not be saved. Keep this document open and try again."));
      }
      return now.page ?? null;
    });
    queue.current = job;
    return job;
  }, []);

  useEffect(() => {
    let current = true;
    const start = live.current.page;
    (start ? loadBody(latest.current.store, start.id) : Promise.resolve(seed())).then((body) => {
      if (!current) return;
      live.current.body = body;
      live.current.saved = JSON.stringify(body);
      shownAt.current = start?.updated_at;
      const draft = readDraft(latest.current.key);
      if (draft && draft.body !== live.current.saved && (!start || draft.at > start.updated_at)) setRecoverable(parseBody(draft.body));
      setOpened({ key: 0, body });
    }, (e) => latest.current.fail(e));
    return () => { current = false; };
    // Opened once; the screen gives this component a new key for a different document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Someone who can only read follows the work: when the writer saves, the new text appears here.
  const updatedAt = page?.updated_at;
  const pageId = page?.id;
  const reading = !!opened && !editable;
  useEffect(() => {
    if (!reading || !pageId || !updatedAt || updatedAt === shownAt.current) return;
    shownAt.current = updatedAt;
    loadBody(latest.current.store, pageId).then((body) => {
      live.current.body = body;
      live.current.saved = JSON.stringify(body);
      setOpened((o) => ({ key: (o?.key ?? 0) + 1, body }));
    }, (e) => latest.current.fail(e));
  }, [reading, pageId, updatedAt]);

  useEffect(() => {
    const now = live.current;
    now.gone = false;
    const flush = () => void save();
    const warn = (e: BeforeUnloadEvent) => { if (now.dirty) { e.preventDefault(); flush(); } };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("beforeunload", warn);
      // Leaving the page saves whatever is waiting.
      flush();
    };
  }, [save]);

  const changed = useCallback((body: PageBody) => {
    const now = live.current;
    const text = JSON.stringify(body);
    now.body = body;
    if (text === now.saved && !now.dirty) return;
    now.dirty = true;
    setStatus("typing");
    keepDraft(latest.current.key, text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 1200);
  }, [save]);

  /** Puts other contents on screen and saves them, keeping what was there as a version. */
  const replace = useCallback(async (body: PageBody) => {
    await save();
    live.current.body = body;
    live.current.dirty = true;
    setOpened((o) => ({ key: (o?.key ?? 0) + 1, body }));
    await save(true);
  }, [save]);

  useImperativeHandle(handle, () => ({
    body: () => live.current.body ?? seed(),
    save,
    hasUnsavedChanges: () => live.current.dirty,
    discard: () => { live.current.gone = true; clearTimeout(timer.current); keepDraft(latest.current.key, null); },
    replace,
    append: (content) => {
      const current = live.current.body;
      if (!editable || live.current.gone || !current) return false;
      if (appendToEditor.current) return appendToEditor.current(content);
      const body = { ...current, doc: { ...current.doc, content: [...(current.doc.content ?? []), ...content] } };
      changed(body);
      setOpened((previous) => ({ key: (previous?.key ?? 0) + 1, body }));
      return true;
    },
  }));

  if (!opened) return <p className="p-6 text-sm text-muted">Opening the document…</p>;
  const saved = data.pages.find((p) => p.id === page?.id);
  const saveLabel = locked ? lockedLabel : !canEdit ? "Read only" : status === "saving" ? "Saving…" : status === "typing" ? "Unsaved changes" : status === "failed" ? "Not saved"
    : saved ? (isTicket ? "Saved" : `Saved ${formatDateTime(saved.updated_at)}`) : "AutoSave on";

  const downloads = ticketTools ?? {
    download: () => setDialog("download"),
    print: () => printBody(minutesExport ? minutesExport(live.current.body!) : live.current.body!, title),
  };
  const canViewVersions = !isTicket && !noVersions && !!saved;
  const versions = () => void save().then(() => setDialog("versions"));
  const restoreDraft = recoverable && editable ? () => {
    if (!window.confirm("Restore your unsaved draft? The current document will be kept in Versions.")) return;
    setRecoverable(null);
    void replace(recoverable);
  } : undefined;
  const saveStatus = status === "failed" && editable
    ? <button type="button" className="underline" onClick={() => void save()}>Not saved · Retry</button>
    : saveLabel;
  const documentEditor = (
    <Suspense fallback={<p role="status" className="p-6 text-sm text-muted">Opening the editor…</p>}>
      <RichEditor key={opened.key} notes={meetingNote}
        renderTools={meetingNote && editable ? editor => <EditorProofreading editor={editor} /> : undefined}
        initial={opened.body} editable={editable} placeholder={placeholder} onChange={changed}
        appendRef={appendToEditor} commenter={commenter} />
    </Suspense>
  );
  const editor = (
    <div className="min-w-0 space-y-2">
      {meetingNote ? <section className="meeting-paper" aria-label={file.label}>
        <header>
          <Icon name="documents" className="size-5 text-accent" />
          <strong>{file.label}</strong>
          <span role="status" className="mr-auto text-xs text-muted">
            {saved && status === "saved" && editable
              ? <>Saved<span className="hidden sm:inline"> {formatDateTime(saved.updated_at)}</span></>
              : saveStatus}
          </span>
          {editable && <button type="button" disabled={status === "saving"} onClick={() => void save(!live.current.page)}
            aria-label="Save" title="Save"><Icon name="save" className="size-4" /></button>}
          <details onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
            onKeyDown={e => { if (e.key === "Escape") { e.currentTarget.open = false; e.currentTarget.querySelector("summary")?.focus(); } }}>
            <summary aria-label="Document actions" title="Document actions"><Icon name="more" /></summary>
            <div onClick={e => { e.currentTarget.parentElement?.removeAttribute("open"); }}>
              {noteOptions && <button type="button" onClick={noteOptions}>Minutes options</button>}
              {canViewVersions && <button type="button" onClick={versions}>Versions</button>}
              <button type="button" onClick={downloads.download}>Download</button>
              <button type="button" onClick={downloads.print}>Print</button>
            </div>
          </details>
        </header>
        {recoverable && editable && <button type="button" onClick={restoreDraft} className="m-3 text-sm text-accent underline">Restore unsaved draft</button>}
        {documentEditor}
      </section> : <EditorDesk key={opened.key} pageHeader={pageHeader} title={title} editable={editable}
        tools={{ ...file, ...downloads,
          recoverDraft: restoreDraft,
          blocked: exportBlocked, pdfOnly: isTicket, versions: canViewVersions ? versions : undefined }}
        status={recoverable && editable && status === "saved" ? "Draft available in File" : saveStatus}
        save={() => void save(!live.current.page)}>
        {documentEditor}
      </EditorDesk>}
      {dialog === "download" && <DownloadDialog title={title} initialFormat={minutesExport ? "pdf" : undefined} body={() => minutesExport ? minutesExport(live.current.body!) : live.current.body!} onClose={() => setDialog(null)} />}
      {dialog === "versions" && saved && <Versions page={saved} title={title} canRestore={editable} onRestore={replace} onClose={() => setDialog(null)} />}
    </div>
  );
  return sidePanel ? <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] 2xl:grid-cols-[minmax(0,1fr)_21rem]">
    {editor}
    <aside className="grid min-w-0 gap-4 lg:col-start-2 lg:row-start-1">{sidePanel}</aside>
  </div> : editor;
}

function Versions({ page, title, canRestore, onRestore, onClose }: { page: Page; title: string; canRestore: boolean; onRestore: (body: PageBody) => Promise<void>; onClose: () => void }) {
  const { store, fail } = useWorkspace();
  const [shown, setShown] = useState<{ version: PageVersion; body: PageBody } | null>(null);
  const open = (version: PageVersion) => loadBody(store, version.id).then((body) => setShown({ version, body }), fail);
  return (
    <Modal title="Versions" onClose={onClose}>
      {(close) => (
        <div className="space-y-3">
          <p className="text-sm text-muted">Earlier copies are kept about every 10 minutes while you write, up to 30.</p>
          <ul className="group-list">
            {(page.versions ?? []).map((v) => (
              <li key={v.id}>
                <button type="button" className="row" aria-pressed={shown?.version.id === v.id} onClick={() => void open(v)}>
                  <span className="flex-1 text-[0.9375rem] font-medium">{formatDateTime(v.saved_at)}</span>
                  <span className="tabular text-[0.8125rem] text-muted">{v.words} words</span>
                </button>
              </li>
            ))}
            {!page.versions?.length && <li className="px-4 py-4 text-[0.9375rem] text-muted">No earlier versions yet.</li>}
          </ul>
          {shown && (
            <>
              <iframe title="Earlier version" sandbox="" srcDoc={toHtml(shown.body, title)} className="h-72 w-full rounded-xl border border-line bg-white" />
              {canRestore && <button type="button" className="btn-primary w-full" onClick={() => void onRestore(shown.body).then(close, fail)}>Restore this version</button>}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
