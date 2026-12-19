import { usePhone } from "@/lib/usePhone";
import { workspaceDefaults } from "@/lib/workspaceDefaults";
import { archivedProjects } from "@/lib/projectArchive";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { documentProjects, memberName, bodyText, type Project, formatBytes, formatDate, formatDateTime, kindLabel, loadBody, savePage, type DocumentFile, type Page, type PageBody, type PageKind } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { ANY_DATE, CalendarFilter, compareDates, hasPeriod, withinDates, type CalendarSelection } from "@/components/CalendarFilter";
import { DocumentNewMenu } from "@/components/DocumentNewMenu";
import { DownloadDialog } from "./DownloadDialog";
import { FilePreview } from "./FilePreview";
import { Icon } from "@/components/icons";
import { Empty, Field, Filter, Modal, PageHeader, PageTools, SearchField } from "@/components/ui";
import { downloadStored } from "@/lib/download";
import { documentTemplates, personalDocuments } from "@/lib/personalDocuments";

const documentsHref = (project: string, folder?: string) =>
  `/meetings?view=documents${project ? `&project=${encodeURIComponent(project)}` : ""}${folder ? `&folder=${encodeURIComponent(folder)}` : ""}`;
type Layout = "list" | "grid";

type Entry = {
  id: string; title: string; modified: string;
} & ({ page: Page; file?: never } | { file: DocumentFile; page?: never });

/** Creates a document with its first contents. */
function useNewPage() {
  const { data, store, insert, update, fail } = useWorkspace();
  const navigate = useNavigate();
  return async (title: string, kind: PageKind, projectId: string | null, body: PageBody, { folder, open = true }: { folder?: string | null; open?: boolean } = {}) => {
    try {
      const page = await insert("pages", { title, kind, project_id: projectId, created_by: data.userId, ...(folder ? { folder_id: folder } : {}) });
      if (!page) return null;
      if (!(await update("pages", page.id, await savePage(store, page, body)))) return null;
      if (open) navigate(`/documents/${page.id}`);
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
  const phone = usePhone();
  const { data, store } = useWorkspace();
  const { archived, projects } = documentProjects(data, archivedProjects(data));
  const [query,setQuery] = useState("");
  const visible = projects.filter(p => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <PageTools><PageHeader title="Documents" note="Your files and folders, organized by project.">
      {(phone ? projects.length > 10 || !!query : !!projects.length) && <SearchField label="Search projects" placeholder="Find a project" value={query} onChange={e => setQuery(e.target.value)} />}
    </PageHeader></PageTools>
    {!projects.length ? <Empty icon="folder">Each project gets a folder here. <Link to="/projects" className="font-semibold underline">Go to Projects</Link></Empty>
      : !visible.length ? <Empty icon="search">No matching projects.</Empty>
      : <ul aria-label="Project folders" className="doc-folders">
        {visible.map(p => {
          const {pages,documents,tree} = personalDocuments(data,p.id,store.mode);
          const count = pages.length+documents.length;
          return <li key={p.id}><Link to={documentsHref(p.id)}>
            <Icon name="folder" /><span>{p.name}<small>{count} {count===1 ? "file" : "files"} · {tree.length} {tree.length===1 ? "folder" : "folders"}{archived.has(p.id) && " · Archived"}</small></span>
            <Icon name="forward" />
          </Link></li>;
        })}
      </ul>}
  </>;
}

export function ProjectDocuments({ project: selected, requestedFolder }: { project: Project; requestedFolder: string | null }) {
  const { data, store } = useWorkspace();
  const phone = usePhone();
  const project = selected.id;
  const [dates, onDatesChange] = useState(ANY_DATE);
  const [sort, onSortChange] = useState("");
  const { pages, documents, tree } = useMemo(
    () => personalDocuments(data, project, store.mode), [data, project, store.mode]
  );
  const folder = tree.find(item => item.id === requestedFolder)?.id ?? null;
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const types = [{ id: "", label: "All types" }];
  if (kind === "documents" || pages.some(p => !folder || p.folder_id === folder)) types.push({ id: "documents", label: "Documents" });
  if (kind === "uploads" || documents.some(f => !folder || f.folder_id === folder)) types.push({ id: "uploads", label: "Uploads" });
  const [layout, setLayout] = useState<Layout>(() => workspaceDefaults(data.workspace).layout);
  const needle = query.trim().toLowerCase();
  const filtering = !!(needle || kind || hasPeriod(dates));
  const hasFiles = types.length > 1;
  const showTools = hasFiles || filtering || tree.some(item => item.parent_id === folder);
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
    <section aria-label="Documents" className="project-documents">
      <PageTools>
        <nav aria-label="Document folders" className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm font-medium">
          <Link className="inline-flex min-h-9 items-center text-accent hover:underline" to={documentsHref("")}>Documents</Link>
          {[{ id: null, name: selected.name }, ...trail].map(item => (
            <span key={item.id ?? project} className="flex min-w-0 items-center gap-1.5">
              <Icon name="forward" className="size-4 shrink-0 text-muted" />
              {item.id === folder ? <h1 aria-current="page">{item.name}</h1> :
                <Link to={documentsHref(project, item.id ?? undefined)} onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) setQuery(""); }} className="inline-flex min-h-9 items-center text-accent hover:underline wrap-anywhere">{item.name}</Link>}
            </span>
          ))}
        </nav>
        <div className="folder-actions flex flex-wrap items-center justify-end gap-2">
          <DocumentActions key={folder} project={project} folder={folder} />
          {!phone && (hasFiles || hasPeriod(dates)) && <CalendarFilter hideOrder value={dates} onChange={onDatesChange}
            dateLabel="Last modified or uploaded" dates={[...pages.map(page => page.updated_at), ...documents.map(file => file.created_at)]} />}
        </div>
        {showTools && (!phone || filtering || pages.length + documents.length + folders.length > 10) && <div className="folder-filters flex min-w-0 flex-wrap items-center gap-2" role="search" aria-label="Filter documents">
          <SearchField label="Search documents" placeholder="Search files and folders" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="flex min-w-0 gap-2">
            {(types.length > 2 || kind) && <Filter label="Type" value={kind} onChange={setKind} options={types} />}
            <select aria-label="Sort documents" className="field w-auto" value={sort} onChange={e => onSortChange(e.target.value)}>
              <option value="">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
              <option value="reverse">Name Z–A</option>
            </select>
          </div>
          <button type="button" aria-label={layout === "list" ? "Grid view" : "List view"} title={layout === "list" ? "Grid view" : "List view"}
            className="btn-quiet px-3!" onClick={() => setLayout(layout === "list" ? "grid" : "list")}>
            <Icon name={layout === "list" ? "grid" : "list"} className="size-4" />
          </button>
          {filtering && <button type="button" className="min-h-9 px-1 text-sm font-semibold text-accent hover:underline" onClick={() => { setQuery(""); setKind(""); onDatesChange(ANY_DATE); }}>Clear filters</button>}
        </div>}
      </PageTools>
      {!!folders.length && <h2 className="mb-3">Folders</h2>}
      {!!folders.length && (
        <ul aria-label="Folders" className={layout === "grid" ? "mb-4 grid grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-3" : "group-list mb-3"}>
          {folders.map((item) => <li key={item.id}>
            <Link to={documentsHref(project, item.id)} onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) setQuery(""); }}
              className={layout === "grid" ? "doc-folder pressable flex min-h-14 items-center gap-3 rounded-xl px-3" : "row min-w-0"}>
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Icon name="folder" className="size-5" /></span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.name}</span>
              <Icon name="forward" className="size-4 shrink-0 text-muted" />
            </Link>
          </li>)}
        </ul>
      )}
      <DocumentEntries key={project + folder} pages={pages} documents={documents} query={query} project={project} folder={folder} kind={kind} filtering={filtering} layout={layout} sort={sort} dates={dates} showEmpty={!folders.length} />
    </section>
  );
}

function DocumentEntries({ pages, documents, query, project, folder, kind, filtering, layout, sort, dates, showEmpty }: {
  pages: Page[]; documents: DocumentFile[]; query: string; project: string; folder: string | null; kind: string; filtering: boolean; layout: Layout; sort: string; dates: CalendarSelection; showEmpty: boolean;
}) {
  const { data,store,remove,update,fail,canEdit } = useWorkspace();
  const [selected,select] = useState("");
  const [download,setDownload] = useState<Page | null>(null);
  const [rename,setRename] = useState<Entry | null>(null);
  const [mode,setMode] = useState("all");
  const storageKey = "cohivra.documents."+data.workspace.id+"."+data.userId+"."+project;
  const [marks, setMarks] = useState<{favorites:string[]; recent:string[]}>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (Array.isArray(saved?.favorites) && Array.isArray(saved?.recent)) return saved;
    } catch { /* Optional personal preferences. */ }
    return {favorites:[],recent:[]};
  });
  function remember(next: typeof marks) {
    setMarks(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Session only. */ }
  }
  function visited(id:string) {
    remember({...marks,recent:[id,...marks.recent.filter(x=>x!==id)].slice(0,40)});
  }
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

  const inFolder = (entry: Page | DocumentFile) => (!folder && (filtering || mode !== "all")) || (entry.folder_id ?? null) === folder;
  const entries: Entry[] = [];
  if (kind !== "uploads") {
    for (const page of pages) {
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
    await newPage(`${p.title} (copy)`, p.kind, project, await loadBody(store, p.id), { folder: p.folder_id, open: false });
  };
  const deleteEntry = (entry: Entry) => {
    if (window.confirm(`Delete “${entry.title}”${entry.page ? " and its earlier versions" : ""}?`)) void remove(entry.page ? "pages" : "documents", entry.id);
  };
  const grid = layout === "grid";
  const visible = mode === "all" ? entries : entries.filter(entry => mode === "favorites" ? marks.favorites.includes(entry.id) : marks.recent.includes(entry.id));
  if (mode === "recent") visible.sort((a,b)=>marks.recent.indexOf(a.id)-marks.recent.indexOf(b.id));
  const current = visible.find(e=>e.id===selected) ?? visible[0];
  const file = current?.file;
  const page = current?.page;
  const history = file ? documents.filter(f=>f.name===file.name && f.project_id===file.project_id && (f.folder_id??null)===(file.folder_id??null)
    && (f.meeting_id??null)===(file.meeting_id??null) && (f.task_id??null)===(file.task_id??null)).sort((a,b)=>b.version-a.version) : [];
  const favorite = current && marks.favorites.includes(current.id);
  function open(entry:Entry) {
    visited(entry.id);
    select(entry.id);
    if (entry.file) setPreviewId(entry.id);
  }
  async function saveName(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rename) return;
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (!name) return;
    const ok = rename.page ? await update("pages",rename.id,{title:name}) : await update("documents",rename.id,{name});
    if (ok) setRename(null);
  }
  if (!entries.length && !filtering && mode==="all" && !folder) return showEmpty ? <Empty icon="documents">{canEdit ? "Create a document or upload files and folders." : "No files here yet."}</Empty> : null;
  return <>
    <div className="doc-heading">
      <h2>Files</h2>
      {["all","favorites","recent"].map(m=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{m}</button>)}
    </div>
    {!current ? <Empty icon="documents">{mode==="favorites" ? "No favorites here yet." : mode==="recent" ? "No recently opened files here." : filtering ? "No files match these filters." : "No files in this folder."}</Empty> :
    <div className="doc-layout">
      <ul aria-label="Documents and uploaded files" className={grid ? "doc-files tiles" : "doc-files lines"}>
        {visible.map(entry => {
          const caption = entry.file ? formatBytes(entry.file.size_bytes) : kindLabel(entry.page!.kind);
          return <li key={entry.id} data-selected={current.id===entry.id}>
            <button type="button" aria-label={"File information for "+entry.title} aria-pressed={current.id===entry.id}
              onClick={()=>select(entry.id)} className="doc-select">
              {grid ? <Thumbnail entry={entry}/> : entry.file ? <Icon name="paperclip" /> : <img src="/document.svg" alt="" className="size-6 shrink-0" />}
              <span><strong>{marks.favorites.includes(entry.id) && "★ "}{entry.title}{entry.file && entry.file.version>1 ? " · v"+entry.file.version : ""}</strong>
              <small>{caption} · {formatDate(entry.modified)}</small></span>
            </button>
            {entry.page ? <Link className="doc-open" to={"/documents/"+entry.id} onClick={()=>open(entry)}>Open</Link>
              : <button type="button" className="doc-open" onClick={()=>open(entry)}>Preview</button>}
          </li>;
        })}
      </ul>
      <aside className="doc-info panel" aria-label="File information">
        <div className="flex items-center justify-between gap-2"><h2>File information</h2>
          <button type="button" aria-pressed={favorite} aria-label="Favorite" title={favorite ? "Remove favorite" : "Add favorite"} className="size-9 text-2xl"
            onClick={()=>remember({...marks,favorites:favorite ? marks.favorites.filter(id=>id!==current.id) : [...marks.favorites,current.id]})}>{favorite ? "★" : "☆"}</button></div>
        <Thumbnail key={"thumbnail-"+current.id} entry={current}/>
        <strong className="block wrap-anywhere">{current.title}</strong>
        <dl>
          <dt>File type</dt><dd>{entryType(current)}</dd>
          <dt>Project</dt><dd>{data.projects.find(p=>p.id===project)?.name}</dd>
          <dt>{file ? "Uploaded by" : "Created by"}</dt><dd>{memberName(data,file ? file.uploaded_by : page!.created_by)}</dd>
          <dt>{file ? "Uploaded" : "Created"}</dt><dd>{formatDateTime((file ?? page!).created_at)}</dd>
          <dt>Last modified</dt><dd>{formatDateTime(current.modified)}</dd>
          <dt>Version</dt><dd>{file ? "v"+file.version : (page?.versions?.length ?? 0)+" saved snapshots"}</dd>
          <dt>Access</dt><dd>{canEdit ? "Can edit" : "View only"}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={()=>file ? void downloadStored(store,"documents",file.path,file.name).catch(fail) : setDownload(page!)}>Download</button>
          {canEdit && <>
            <button type="button" className="btn-quiet" onClick={()=>setRename(current)}>Rename</button>
            {page && <button type="button" className="btn-quiet" onClick={()=>void copy(page).catch(fail)}>Duplicate</button>}
            <button type="button" className="btn-quiet" onClick={()=>deleteEntry(current)}>Delete</button>
          </>}
        </div>
        <details key={"versions-"+current.id}><summary>Version history</summary>
          {history.map(f=><button type="button" key={f.id} onClick={()=>setPreviewId(f.id)}>v{f.version} · {formatDateTime(f.created_at)}</button>)}
          {page && <>
            <Link to={"/documents/"+page.id} onClick={()=>visited(page.id)}>Open editor to restore versions ↗</Link>
            {page.versions?.map(v=><button type="button" key={v.id} onClick={()=>setDownload({...page,id:v.id})}>Download · {formatDateTime(v.saved_at)}</button>)}
            {!page.versions?.length && <p>No previous versions.</p>}
          </>}
        </details>
      </aside>
    </div>}
    {rename && <Modal title="Rename file" onClose={()=>setRename(null)}>{()=> <form onSubmit={saveName} className="space-y-4">
      <Field label="File name"><input name="name" autoFocus required pattern=".*\S.*" defaultValue={rename.title} className="field" /></Field>
      <button className="btn-primary">Rename</button>
    </form>}</Modal>}
    {preview && <FilePreview key={preview.id} file={preview} onClose={() => setPreviewId(null)} />}
    {download && <DownloadDialog title={download.title} body={()=>loadBody(store,download.id)} onClose={()=>setDownload(null)}/>}
  </>;
}

function entryType(entry:Entry) {
  if (entry.page) return kindLabel(entry.page.kind);
  return entry.file.name.match(/\.([a-z0-9]{1,9})$/i)?.[1].toUpperCase() ?? entry.file.mime;
}

function Thumbnail({entry}: {entry:Entry}) {
  const {store} = useWorkspace();
  const [url,setUrl] = useState("");
  const path = entry.file?.mime.startsWith("image/") ? entry.file.path : null;
  useEffect(()=>{
    if (!path) return;
    let active=true;
    void store.fileUrl("documents",path).then(src=>{if(active && src) setUrl(src);}).catch(()=>{});
    return ()=>{active=false;};
  },[path,store]);
  return <span aria-hidden="true" className="doc-thumb" data-type={entryType(entry)} style={url ? {backgroundImage:"url("+JSON.stringify(url)+")"} : undefined}>
    {!url && (entry.page?.excerpt ? <span>{entry.page.excerpt}</span> : <><img src="/document.svg" alt="" />{entryType(entry)}</>)}
  </span>;
}

export function NewDocument({ projectId, folder, onClose }: { projectId: string; folder: string | null; onClose: () => void }) {
  const { error } = useWorkspace();
  const newPage = useNewPage();
  const [template, setTemplate] = useState(documentTemplates[0].id);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const chosen = documentTemplates.find((t) => t.id === template)!;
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
              {documentTemplates.map((t) => (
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
