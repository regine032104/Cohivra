import { archivedProjects } from "@/lib/projectArchive";
import { useNavigate } from "react-router-dom";
import { useEffect, useId, useRef, useState } from "react";

import { useWorkspace } from "@cohivra/shared/react";
import { NewMeeting, NewProject, NewTask, NewTicket } from "./CreationForms";
import { Icon, type IconName } from "./icons";

const ACTIONS = [
  { id: "project", label: "New project", icon: "projects" },
  { id: "ticket", label: "New ticket", icon: "tickets" },
  { id: "meeting", label: "New meeting", icon: "meetings" },
  { id: "task", label: "New task", icon: "tasks" },
] as const;

export function HomeCreate({ projectId: selectedProject, onNewTask }: {
  projectId?: string;
  onNewTask?: () => void;
}) {
  const { data, canEdit } = useWorkspace();
  const navigate = useNavigate();
  const [creating, setCreating] = useState<(typeof ACTIONS)[number]["id"] | null>(null);
  const archived = archivedProjects(data);
  const projectId = selectedProject ?? data.projects.find((project) => !archived.has(project.id))?.id ?? "";

  if (!canEdit) return null;
  const close = () => setCreating(null);

  return (
    <>
      <CreateMenu actions={ACTIONS.map(action => ({ ...action,
        disabled: action.id === "task" && !projectId ? "Create a project first" : undefined
      }))} onSelect={id => {
        if (id === "task" && onNewTask) onNewTask();
        else setCreating(id);
      }} />
      {creating === "project" && <NewProject onClose={close} onCreated={(id) => navigate(`/projects?view=overview&project=${encodeURIComponent(id)}`)} />}
      {creating === "ticket" && <NewTicket onClose={close} projectId={projectId} />}
      {creating === "meeting" && <NewMeeting onClose={close} projectId={selectedProject ?? ""} />}
      {creating === "task" && <NewTask onClose={close} projectId={projectId} assigneeId=""
        onCreated={(id) => navigate(`/tasks/${encodeURIComponent(id)}`)} />}
    </>
  );
}

export function CreateMenu<T extends string>({ actions, onSelect }: {
  actions: { id: T; label: string; icon: IconName; disabled?: string }[];
  onSelect: (id: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  return (
      <div ref={anchor} className="relative shrink-0"
        onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open) return;
          event.preventDefault();
          setOpen(false);
          trigger.current?.focus();
        }}>
        <button ref={trigger} type="button" className="btn-primary" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
          <Icon name="plus" className="size-4" />Create<Icon name={open ? "up" : "down"} className="size-3.5" />
        </button>
        {open && (
          <ul id={id} aria-label="Create options" className="absolute right-0 top-full z-40 mt-2 w-48 rounded-xl border border-line material p-1.5 shadow-lg">
            {actions.map(({ id, label, icon, disabled }) => {

              return <li key={id}>
                <button type="button" disabled={!!disabled} className="pressable flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium enabled:hover:bg-accent-soft disabled:text-muted"
                  onClick={() => {
                    setOpen(false);
                    trigger.current?.focus();
                    onSelect(id);
                  }}>
                  <Icon name={icon} className="size-4 shrink-0 text-accent" />
                  <span>{label}{disabled && <span className="block text-xs font-normal">{disabled}</span>}</span>
                </button>
              </li>;
            })}
          </ul>
        )}
      </div>
  );
}
