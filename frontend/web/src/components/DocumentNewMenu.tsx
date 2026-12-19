import { usePhone } from "@/lib/usePhone";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { folderDestination, projectDocuments, projectFolderTree, reservedFolderName } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { rememberFolder } from "@/lib/personalDocuments";
import { saveFile } from "./Files";
import { Icon } from "./icons";
import { Field, Modal } from "./ui";

const folderKey = (parent: string | null, name: string) => JSON.stringify([parent, name.trim().toLowerCase()]);
const ACTIONS = [
  { id: "folder", label: "New folder", icon: "folder" },
  { id: "file-upload", label: "File upload", icon: "upload" },
  { id: "folder-upload", label: "Folder upload", icon: "folder" },
  { id: "document", label: "New document", icon: "documents" },
] as const;

export function DocumentNewMenu({ parent, project, onNewDocument }: { parent: string | null; project: string; onNewDocument: () => void }) {
  const phone = usePhone();
  const { store, refresh, fail, dismissError } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("");
  const menu = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLUListElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const folderPicker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    function fitPanel() {
      if (!menu.current || !panel.current) return;
      const left = menu.current.getBoundingClientRect().right - panel.current.offsetWidth;
      panel.current.style.translate = `${Math.max(0, 16 - left)}px`;
    }
    function outside(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }
    fitPanel();
    window.addEventListener("resize", fitPanel);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", fitPanel);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function upload(event: ChangeEvent<HTMLInputElement>, directory: boolean) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    setUploading(true);
    setStatus("");
    dismissError();
    let saved = 0;
    let firstError: string | undefined;
    try {
      const snapshot = await store.load();
      const root = directory ? await folderDestination(store, snapshot, project, parent) : parent;
      const folders = new Map(snapshot.document_folders.map((folder) => [folderKey(folder.parent_id, folder.name), folder.id]));

      for (const file of files) {
        try {
          let destination = root;
          if (directory) {
            const names = file.webkitRelativePath.split("/").slice(0, -1);
            if (!names.length) throw new Error("The browser did not provide the folder path.");
            for (const name of names) {
              if (reservedFolderName(name)) throw new Error("This folder name is reserved for project folders.");
              const key = folderKey(destination, name);
              const existing = folders.get(key);
              if (existing) destination = existing;
              else {
                const folder = await store.insert("document_folders", { parent_id: destination, name });
                if (store.mode === "cloud") rememberFolder(snapshot, folder.id);
                destination = folder.id;
                folders.set(key, destination);
              }
            }
          }
          const entry = await saveFile(store, snapshot, { project_id: project, ...(destination ? { folder_id: destination } : {}) }, file);
          snapshot.documents.push(entry);
          saved += 1;
        } catch (error) {
          firstError ??= error instanceof Error ? error.message : "The upload failed.";
        }
      }
      if (saved) setStatus(`${saved} ${saved === 1 ? "file" : "files"} uploaded.`);
      if (firstError) fail(new Error(`${files.length - saved} of ${files.length} files could not be uploaded. ${firstError}`));
    } catch (error) { fail(error); }
    finally {
      await refresh();
      setUploading(false);
    }
  }

  function choose(id: (typeof ACTIONS)[number]["id"]) {
    setOpen(false);
    trigger.current?.focus();
    switch (id) {
      case "folder": setCreating(true); break;
      case "file-upload": filePicker.current?.click(); break;
      case "folder-upload": folderPicker.current?.click(); break;
      case "document": onNewDocument(); break;
    }
  }
  return (
    <div ref={menu} className="relative shrink-0" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button ref={trigger} type="button" className="btn-primary" aria-expanded={open} disabled={uploading} onClick={() => setOpen(!open)}>
        <Icon name="plus" className="size-4" />{uploading ? "Uploading…" : phone ? "Create" : "New"}<Icon name="down" className="size-3.5" />
      </button>
      {open && (
        <ul ref={panel} aria-label="New items" className="absolute right-0 top-full z-30 mt-2 w-[min(12rem,calc(100vw-2rem))] rounded-xl border border-line material p-1.5 shadow-lg">
          {ACTIONS.map(({ id, label, icon }) => <li key={id} className={id === "document" ? "mt-1 border-t border-line pt-1" : ""}>
            <button type="button" className="pressable flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-accent-soft hover:text-accent"
              onClick={() => choose(id)}>
              <Icon name={icon} className="size-4 text-accent" />{label}
            </button>
          </li>)}
        </ul>
      )}
      <input ref={filePicker} type="file" multiple hidden onChange={(event) => void upload(event, false)} />
      <input ref={(input) => { folderPicker.current = input; if (input) input.webkitdirectory = true; }} type="file" multiple hidden onChange={(event) => void upload(event, true)} />
      <span className="sr-only" role="status">{status}</span>
      {creating && <NewFolder project={project} parent={parent} onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewFolder({ project, parent, onClose }: { project: string; parent: string | null; onClose: () => void }) {
  const { data, store, refresh } = useWorkspace();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function create(event: FormEvent, close: () => void) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || reservedFolderName(trimmed) || trimmed === "." || trimmed === ".." || trimmed.includes("/") || trimmed.includes("\\")) {
      setError("Enter a valid folder name.");
      return;
    }
    const { pages, documents } = projectDocuments(data, project);
    const { folders } = projectFolderTree(data, project, [...pages, ...documents]);
    if (folders.some((folder) => folderKey(folder.parent_id, folder.name) === folderKey(parent, trimmed))) {
      setError("A folder with that name already exists here.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const destination = await folderDestination(store, data, project, parent);
      const folder = await store.insert("document_folders", { parent_id: destination, name: trimmed });
      if (store.mode === "cloud") rememberFolder(data, folder.id);
      await refresh();
      close();
    } catch (error) { setError(error instanceof Error ? error.message : "The folder could not be created."); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="New folder" onClose={onClose}>
      {(close) => <form onSubmit={(event) => void create(event, close)} className="space-y-4">
        <Field label="Folder name"><input className="field" value={name} onChange={(event) => setName(event.target.value)} required autoFocus /></Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>Create folder</button>
      </form>}
    </Modal>
  );
}
