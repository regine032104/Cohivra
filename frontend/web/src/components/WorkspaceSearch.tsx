import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { searchWorkspace, type SearchResult } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { DESTINATIONS } from "@/lib/navigation";
import { FilePreview } from "./FilePreview";
import { Icon } from "./icons";
import { Modal } from "./ui";

function destination({ id, label }: SearchResult) {
  switch (label) {
    case "Project": return "/projects?view=overview&project=" + id;
    case "Task": return "/tasks/" + id;
    case "QA ticket": return "/tickets/" + id;
    case "Meeting": return "/meetings/" + id;
    default: return "/documents/" + id;
  }
}

export function WorkspaceSearch({ shortcutOnly = false }: { shortcutOnly?: boolean }) {
  const { data } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = previewId ? data.documents.find(file => file.id === previewId) : undefined;
  const [q, setQ] = useState("");
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const term = q.trim().toLowerCase();
  const results = open && term ? searchWorkspace(data, term) : [];
  const files = open && term ? data.documents.filter(file => file.name.toLowerCase().includes(term)).slice(0, 12) : [];
  const sections = DESTINATIONS.filter(([, name]) => name.toLowerCase().includes(term));
  const links = [
    ...results.map(r => ({ href: destination(r), name: r.title, detail: r.label })),
    ...sections.map(([href, name]) => ({ href, name, detail: "Go to" })),
  ];
  function navigate(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.nativeEvent.isComposing || !(links.length || files.length)) return;
    const options = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("a, button"));
    const index = options.indexOf(e.target as HTMLElement);
    if (e.key === "Enter" && index < 0 && term) {
      e.preventDefault();
      options[0]?.click();
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const next = index + (e.key === "ArrowDown" ? 1 : -1);
    if (next < 0 || next >= options.length) e.currentTarget.querySelector("input")?.focus();
    else options[next].focus();
  }
  function dismiss() { setOpen(false); setQ(""); }
  return <>
    {!shortcutOnly && <button type="button" className="ml-auto flex shrink-0 items-center gap-3 rounded-lg p-2 text-muted hover:bg-sunken" aria-label="Search workspace" onClick={() => setOpen(true)}>
      <Icon name="search" /><span>Search<span className="search-scope"> projects, tasks, files…</span></span>
    </button>}
    {preview && <FilePreview file={preview} onClose={() => setPreviewId(null)} />}
    {open && <Modal title="Search workspace" onClose={dismiss}>{() => <div onKeyDown={navigate}>
      <input className="field" autoFocus aria-label="Search work, files and pages" placeholder="Find work, files or pages" value={q} onChange={e => setQ(e.target.value)} />
      <div className="mt-3 divide-y divide-line">
        {!term && <p className="py-2 text-sm text-muted">Go to a page</p>}
        {links.map(({ href, name, detail }) => <Link key={href} to={href} onClick={dismiss}
          className="flex items-center justify-between gap-2 rounded-lg p-3 hover:bg-sunken focus-visible:bg-accent-soft">
          <strong className="min-w-0 wrap-anywhere">{name}</strong>
          {term && <span className="shrink-0 text-sm text-muted">{detail}</span>}
          {!term && <Icon name="forward" className="size-4 text-muted" />}
        </Link>)}
        {files.map(file => <button key={file.id} type="button" onClick={() => { dismiss(); setPreviewId(file.id); }}
          className="flex w-full items-center justify-between gap-2 rounded-lg p-3 text-left hover:bg-sunken focus-visible:bg-accent-soft">
          <strong className="min-w-0 wrap-anywhere">{file.name}</strong>
          <span className="max-w-[45%] truncate text-sm text-muted">{data.projects.find(p => p.id === file.project_id)?.name ?? "File"} · v{file.version}</span>
        </button>)}
        {!links.length && !files.length && <p role="status" className="py-4 text-sm text-muted">No matches. Try part of a title or page name.</p>}
      </div>
    </div>}</Modal>}
  </>;
}
