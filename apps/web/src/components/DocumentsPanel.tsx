"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { documentProjects, bodyText, projectDocuments, projectFolderTree, type Project, DOCUMENT_GROUPS, documentGroup, formatBytes, formatDate, formatDateTime, isTicket, kindLabel, loadBody, savePage, TEMPLATES, type DocumentFile, type Page, type PageBody, type PageKind } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { ANY_DATE, CalendarFilter, compareDates, hasPeriod, withinDates, type CalendarSelection } from "@/components/CalendarFilter";
import { DocumentNewMenu } from "@/components/DocumentNewMenu";
import { FilePreview } from "./FilePreview";
import { Icon } from "@/components/icons";
import { Empty, Field, Filter, Glide, Modal, PageHeader, PageTools, SearchField } from "@/components/ui";
import { downloadStored } from "@/lib/download";

const documentsHref = (project: string, folder?: string) =>
  `/meetings?view=documents${project ? `&project=${encodeURIComponent(project)}` : ""}${folder ? `&folder=${encodeURIComponent(folder)}` : ""}`;
type Layout = "list" | "grid";

type Entry = {
  id: string; title: string; modified: string;
} & ({ page: Page; file?: never } | { file: DocumentFile; page?: never });

/** Creates a document with its first contents. */
function useNewPage() {
  const { data, store, insert, update, fail } = useWorkspace();
  const router = useRouter();
  return async (title: string, kind: PageKind, projectId: string | null, body: PageBody, { folder, open = true }: { folder?: string | null; open?: boolean } = {}) => {
    try {
      const page = await insert("pages", { title, kind, project_id: projectId, created_by: data.userId, ...(folder ? { folder_id: folder } : {}) });
      if (!page) return null;
      if (!(await update("pages", page.id, await savePage(store, page, body)))) return null;
      if (open) router.push(`/documents/${page.id}`, { transitionTypes: ["nav-forward"] });
      return page;
    } catch (e) { fail(e); return null; }
  };
}

function DocumentActions({ project, folder }: { project: string; folder: string | null }) {
  const { canEdit } = useWorkspace();
  const [creating, setCreating] = useState(false);
  if (!canEdit) return null;
  return (
    <>
      <DocumentNewMenu parent={folder} project={project} onNewDocument={() => setCreating(true)} />
      {creating && <NewDocument projectId={project} folder={folder} onClose={() => setCreating(false)} />}
    </>
  );
}

export function ProjectFolders() {
  const { data } = useWorkspace();
  const { archived, projects } = documentProjects(data);
  return <>
    <PageTools><PageHeader title="Documents" note="Open a project folder to view its documents and files." /></PageTools>
    {!projects.length ? <Empty icon="folder">Each project gets a folder here. <Link href="/projects" className="font-semibold text-accent underline">Go to Projects</Link></Empty>
      : <ul aria-label="Project folders" className="group-list panel mx-0! p-1!">
        {projects.map(p => <li key={p.id}>
          <Link href={documentsHref(p.id)} className="row min-w-0" transitionTypes={["nav-forward"]}>
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Icon name="folder" className="size-5" /></span>
            <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold wrap-anywhere">{p.name}</span>
            {archived.has(p.id) && <span className="text-xs text-muted">Archived</span>}
            <Icon name="forward" className="size-4 shrink-0 text-muted" />
          </Link>
        </li>)}
      </ul>}
  </>;
}

export function ProjectDocuments({ project: selected, requestedFolder }: { project: Project; requestedFolder: string | null }) {
  const { data } = useWorkspace();
  const project = selected.id;
  const [dates, onDatesChange] = useState(ANY_DATE);
  const [sort, onSortChange] = useState("");
  const { pages, documents, tree } = useMemo(() => {
    const scoped = projectDocuments(data, project);
    const hidden = new Set(data.tasks.filter(isTicket).map(t => t.id));
    const pages = scoped.pages.filter(page => !(page.kind === "mom" && page.meeting_id) && !(page.task_id && hidden.has(page.task_id)));
    return { pages, documents: scoped.documents, tree: projectFolderTree(data, project, [...pages, ...scoped.documents]).folders };
  }, [data, project]);
  const folder = tree.find(item => item.id === requestedFolder)?.id ?? null;
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const groups = new Set(pages.filter(p => !folder || p.folder_id === folder).map(documentGroup));
  const types = [{ id: "", label: "All types" }, ...DOCUMENT_GROUPS.filter(g => groups.has(g.id) || kind === g.id)];
  if (kind === "uploads" || documents.some(f => !folder || f.folder_id === folder)) types.push({ id: "uploads", label: "Uploads" });
  const [layout, setLayout] = useState<Layout>("list");
  const needle = query.trim().toLowerCase();
  const filtering = !!(needle || kind || hasPeriod(dates));
  const byId = new Map(tree.map((item) => [item.id, item]));
  const trail = [];
  const seen = new Set<string>();
  for (let item = folder ? byId.get(folder) : undefined; item && !seen.has(item.id); item = item.parent_id ? byId.get(item.parent_id) : undefined) {
    trail.unshift(item);
    seen.add(item.id);
  }
  const folders = kind || hasPeriod(dates) ? [] : tree
    .filter((item) => item.parent_id === folder && item.name.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) * (sort === "reverse" ? -1 : 1));
  return (
    <section aria-label="Documents">
      <PageTools>
        <PageHeader title={selected.name} back={{ href: documentsHref(""), label: "Documents" }}
          calendar={<CalendarFilter hideOrder value={dates} onChange={onDatesChange}
            dateLabel="Last modified or uploaded" dates={[...pages.map(page => page.updated_at), ...documents.map(file => file.created_at)]} />}>
          <DocumentActions key={folder} project={project} folder={folder} />
        </PageHeader>
        {trail.length > 0 && <nav aria-label="Document folders" className="mb-4 flex min-w-0 flex-wrap items-center gap-2 px-1 py-1 text-lg font-semibold">
          <Link className="shrink-0 text-accent hover:underline" href={documentsHref(project)} onNavigate={() => setQuery("")}>Project folder</Link>
          {trail.map((item) => <span key={item.id} className="flex min-w-0 items-center gap-2">
            <Icon name="forward" className="size-4 shrink-0 text-muted" />
            {item.id === folder ? <span aria-current="page" className="truncate">{item.name}</span> : <Link href={documentsHref(project, item.id)} onNavigate={() => setQuery("")} className="truncate text-accent hover:underline">{item.name}</Link>}
          </span>)}
        </nav>}
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap" role="search" aria-label="Filter documents">
          <div className="min-w-0 sm:flex-1 sm:basis-40">
            <SearchField label="Search documents" placeholder="Search files or text" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="col-span-2 flex min-w-0 gap-2 max-sm:row-start-2 max-sm:[&_select]:px-1.5! max-sm:[&_select:first-child]:basis-36!">
            <Filter label="Type" value={kind} onChange={setKind} options={types} />
            <select aria-label="Sort documents" className="field w-auto" value={sort} onChange={e => onSortChange(e.target.value)}>
              <option value="">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
              <option value="reverse">Name Z–A</option>
            </select>
          </div>
          <button type="button" aria-label={layout === "list" ? "Grid view" : "List view"} title={layout === "list" ? "Grid view" : "List view"}
            className="btn-quiet col-start-2 row-start-1 px-3!" onClick={() => setLayout(layout === "list" ? "grid" : "list")}>
            <Icon name={layout === "list" ? "grid" : "list"} className="size-4" />
          </button>
          {filtering && <button type="button" className="col-span-2 min-h-9 justify-self-start px-1 text-sm font-semibold text-accent hover:underline" onClick={() => { setQuery(""); setKind(""); onDatesChange(ANY_DATE); }}>Clear filters</button>}
        </div>
      </PageTools>
      {!!folders.length && (
        <ul aria-label="Folders" className={layout === "grid" ? "mb-4 grid grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-3" : "group-list mb-3"}>
          {folders.map((item) => <li key={item.id}>
            <Link href={documentsHref(project, item.id)} onNavigate={() => setQuery("")}
              className={layout === "grid" ? "pressable flex min-h-14 items-center gap-3 rounded-xl border border-line bg-surface px-3 hover:bg-accent-soft" : "row min-w-0"}>
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Icon name="folder" className="size-5" /></span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.name}</span>
              <Icon name="forward" className="size-4 shrink-0 text-muted" />
            </Link>
          </li>)}
        </ul>
      )}
      <DocumentEntries pages={pages} documents={documents} query={query} project={project} folder={folder} kind={kind} filtering={filtering} layout={layout} sort={sort} dates={dates} showEmpty={!folders.length} />
    </section>
  );
}

function DocumentEntries({ pages, documents, query, project, folder, kind, filtering, layout, sort, dates, showEmpty }: {
  pages: Page[]; documents: DocumentFile[]; query: string; project: string; folder: string | null; kind: string; filtering: boolean; layout: Layout; sort: string; dates: CalendarSelection; showEmpty: boolean;
}) {
  const { store, remove, fail, canEdit } = useWorkspace();
  const newPage = useNewPage();
  const [words, setWords] = useState<Record<string, string>>({});
  const [previewId, setPreviewId] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const searching = !!needle && kind !== "uploads";
  // The full text is only read once someone searches.
  useEffect(() => {
    if (!searching) return;
    let current = true;
    void Promise.all(pages.map(async (p) => [p.id, bodyText(await loadBody(store, p.id)).toLowerCase()] as const))
      .then((all) => { if (current) setWords(Object.fromEntries(all)); }, fail);
    return () => { current = false; };
  }, [searching, pages, store, fail]);

  const inFolder = (entry: Page | DocumentFile) => (!folder && filtering) || (entry.folder_id ?? null) === folder;
  const entries: Entry[] = [];
  if (kind !== "uploads") {
    for (const page of pages) {
      if (kind && documentGroup(page) !== kind) continue;
      if (inFolder(page) && withinDates(page.updated_at, dates) && (!needle || `${page.title} ${page.excerpt}`.toLowerCase().includes(needle) || words[page.id]?.includes(needle))) {
        entries.push({ id: page.id, title: page.title, modified: page.updated_at, page });
      }
    }
  }
  if (!kind || kind === "uploads") {
    for (const file of documents) {
      if (inFolder(file) && withinDates(file.created_at, dates) && file.name.toLowerCase().includes(needle)) {
        entries.push({ id: file.id, title: file.name, modified: file.created_at, file });
      }
    }
  }
  entries.sort((a, b) => sort === "name" ? a.title.localeCompare(b.title, undefined, { numeric: true })
    : sort === "reverse" ? b.title.localeCompare(a.title, undefined, { numeric: true }) : compareDates(a.modified, b.modified, sort === "oldest" ? "earliest" : "latest"));

  const preview = documents.find((file) => file.id === previewId);
  const copy = async (p: Page) => {
    const kind = p.kind === "mom" || p.kind === "agenda" || p.kind === "meeting_notes" ? "doc" : p.kind;
    await newPage(`${p.title} (copy)`, kind, project, await loadBody(store, p.id), { folder: p.folder_id, open: false });
  };
  const deleteEntry = (entry: Entry) => {
    if (window.confirm(`Delete “${entry.title}”${entry.page ? " and its earlier versions" : ""}?`)) void remove(entry.page ? "pages" : "documents", entry.id);
  };
  const grid = layout === "grid";

  if (!entries.length) return showEmpty ? <Empty icon="documents">{filtering ? "No files match these filters." : "No files here yet."}</Empty> : null;
  return (
    <>
      <ul aria-label="Documents and uploaded files" className={grid ? "grid grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-3" : "divide-y divide-line rounded-xl border border-line bg-surface"}>
        {entries.map(entry => {
          const { page, file, title, modified } = entry;
          const group = page && documentGroup(page);
          const icon = file ? "paperclip" : group === "meeting" ? "meetings" : group === "task" ? "tasks" : "documents";
          const type = page ? kindLabel(page.kind) : "Uploaded file";
          const excerpt = page?.excerpt.startsWith(title) ? page.excerpt.slice(title.length).trimStart() : page?.excerpt;
          const info = <time dateTime={modified} title={formatDateTime(modified)} className="shrink-0 text-xs text-muted">{formatDate(modified)}</time>;
          const content = <>
            {grid && <span aria-hidden="true" className="flex h-24 items-center justify-center rounded-lg bg-sunken p-3 text-muted">
              {excerpt ? <span className="line-clamp-4 text-xs leading-relaxed">{excerpt}</span> : <Icon name={icon} className="size-8 text-accent" />}
            </span>}
            <span className={grid ? "flex min-w-0 flex-1 items-center pr-10" : "flex min-w-0 flex-1 items-center gap-3"}>
              {!grid && <span title={type} className="text-accent"><Icon name={icon} /></span>}
              <span className="min-w-0 flex-1">
                {!title.toLowerCase().startsWith(type.toLowerCase()) && <span className="sr-only">{type}, </span>}
                <span className={grid ? "line-clamp-2 text-sm font-semibold wrap-anywhere" : "line-clamp-2 text-sm font-semibold wrap-anywhere sm:block sm:truncate"} title={title}>
                  {title}{file && file.version > 1 ? ` · v${file.version}` : ""}
                </span>
                <span className={grid ? "block" : "block sm:hidden"}>{info}</span>
              </span>
              {!grid && <span className="hidden items-center gap-6 sm:flex">
                {file && <span className="text-xs text-muted">{formatBytes(file.size_bytes)}</span>}
                <span className="w-24 text-right">{info}</span>
              </span>}
            </span>
          </>;
          const openClass = grid ? "flex min-w-0 flex-1 flex-col gap-3 rounded-xl p-3 text-left" : "flex min-w-0 flex-1 items-center gap-3 rounded-lg px-4 py-2 text-left sm:min-h-12";
          return (
            <Glide key={entry.id} id={`library-${entry.id}`} steady>
              <li className={grid ? "card relative flex min-w-0 hover:bg-sunken/40" : "flex min-w-0 items-center pr-2 hover:bg-sunken/40 first:rounded-t-xl last:rounded-b-xl"}>
                {page ? <Link href={`/documents/${entry.id}`} transitionTypes={["nav-forward"]} className={openClass}>{content}</Link>
                  : <button type="button" onClick={() => setPreviewId(entry.id)} className={openClass}>{content}</button>}
                {(canEdit || file) && <EntryActions title={title} grid={grid}
                  action={file ? "Download" : "Duplicate"}
                  onAction={() => void (file ? downloadStored(store, "documents", file.path, file.name) : copy(page)).catch(fail)}
                  onDelete={canEdit ? () => deleteEntry(entry) : undefined} />}
              </li>
            </Glide>
          );
        })}
      </ul>
      {preview && <FilePreview file={preview} onClose={() => setPreviewId(null)} />}
    </>
  );
}

function EntryActions({ title, grid, action, onAction, onDelete }: {
  title: string; grid: boolean; action: "Download" | "Duplicate"; onAction: () => void; onDelete?: () => void;
}) {
  const [placement, setPlacement] = useState<"above" | "below" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!placement) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setPlacement(null);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [placement]);

  function close() {
    setPlacement(null);
    trigger.current?.focus({ preventScroll: true });
  }
  const item = "flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-sunken";
  return <div ref={root} className={grid ? "absolute bottom-2 right-2" : "relative"}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setPlacement(null); }}
    onKeyDown={e => { if (e.key === "Escape") close(); }}>
    <button ref={trigger} type="button" aria-label={`Actions for ${title}`} title="Actions" aria-expanded={!!placement}
      className="grid size-11 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink aria-expanded:bg-sunken md:size-9"
      onClick={e => {
        e.currentTarget.focus({ preventScroll: true });
        const rect = e.currentTarget.getBoundingClientRect();
        setPlacement(placement ? null : window.innerHeight - rect.bottom < 180 && rect.top > 110 ? "above" : "below");
      }}>
      <Icon name="more" className="size-5 [&_path]:stroke-[3]" />
    </button>
    {placement && <div className={`absolute right-0 z-20 w-40 rounded-xl border border-line bg-surface p-1 shadow-lg ${placement === "above" ? "bottom-full mb-1" : "top-full mt-1"}`}>
      <button type="button" className={item} onClick={() => { close(); onAction(); }}>
        <Icon name={action === "Download" ? "download" : "copy"} className="size-4" />{action}
      </button>
      {onDelete && <button type="button" className={`${item} text-danger`} onClick={() => { close(); onDelete(); }}>
        <Icon name="trash" className="size-4" />Delete
      </button>}
    </div>}
  </div>;
}

function NewDocument({ projectId, folder, onClose }: { projectId: string; folder: string | null; onClose: () => void }) {
  const { error } = useWorkspace();
  const newPage = useNewPage();
  const [template, setTemplate] = useState(TEMPLATES[0].id);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const chosen = TEMPLATES.find((t) => t.id === template)!;
    setBusy(true);
    await newPage(title.trim() || (chosen.id === "blank" ? "Untitled document" : chosen.label), chosen.kind, projectId, chosen.body(), { folder });
    setBusy(false);
  }
  return (
    <Modal title="New document" onClose={onClose}>
      {() => (
        <form onSubmit={submit} className="space-y-4">
          <fieldset>
            <legend className="eyebrow mb-1.5 px-1">Start from</legend>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATES.map((t) => (
                <label key={t.id} className={`pressable flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-accent ${template === t.id ? "border-accent bg-accent-soft text-accent" : "border-line"}`}>
                  <input type="radio" name="template" className="sr-only" checked={template === t.id} onChange={() => setTemplate(t.id)} />
                  <Icon name="documents" className="size-5" />{t.label}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Title"><input className="field" placeholder="Untitled document" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <button className="btn-primary w-full" disabled={busy}>Create document</button>
        </form>
      )}
    </Modal>
  );
}
