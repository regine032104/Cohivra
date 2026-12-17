"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { archivedProjects } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { NewMeeting, NewProject, NewTask, NewTicket } from "./CreationForms";
import { Icon } from "./icons";

const ACTIONS = [
  { id: "project", label: "New project", icon: "projects" },
  { id: "ticket", label: "New ticket", icon: "tickets" },
  { id: "meeting", label: "New meeting", icon: "meetings" },
  { id: "task", label: "New task", icon: "tasks" },
] as const;

export function HomeCreate() {
  const { data, canEdit } = useWorkspace();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState<(typeof ACTIONS)[number]["id"] | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const archived = archivedProjects(data);
  const projectId = data.projects.find((project) => !archived.has(project.id))?.id ?? data.projects[0]?.id ?? "";

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  if (!canEdit) return null;
  const close = () => setCreating(null);

  return (
    <>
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
          <ul id={id} aria-label="Create options" className="absolute right-0 top-full z-40 mt-2 w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
            {ACTIONS.map(({ id, label, icon }) => {
              const needsProject = id === "task" && !projectId;
              return <li key={id}>
                <button type="button" disabled={needsProject} className="pressable flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium enabled:hover:bg-accent-soft disabled:text-muted"
                  onClick={() => { setOpen(false); trigger.current?.focus(); setCreating(id); }}>
                  <Icon name={icon} className="size-4 shrink-0 text-accent" />
                  <span>{label}{needsProject && <span className="block text-xs font-normal">Create a project first</span>}</span>
                </button>
              </li>;
            })}
          </ul>
        )}
      </div>
      {creating === "project" && <NewProject onClose={close} onCreated={(id) => router.push(`/projects?view=overview&project=${encodeURIComponent(id)}`, { transitionTypes: ["nav-forward"] })} />}
      {creating === "ticket" && <NewTicket onClose={close} projectId={projectId} />}
      {creating === "meeting" && <NewMeeting onClose={close} projectId="" />}
      {creating === "task" && <NewTask onClose={close} projectId={projectId} status="todo" priority="medium" assigneeId=""
        onCreated={(id) => router.push(`/tasks/${encodeURIComponent(id)}`, { transitionTypes: ["nav-forward"] })} />}
    </>
  );
}
