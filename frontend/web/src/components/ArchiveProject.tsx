import { useState } from "react";
import type { Project } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { canArchive } from "@/lib/projectArchive";
import { Icon } from "./icons";

export function ArchiveProject({ project, compact = false }: { project: Project; compact?: boolean }) {
  const { data, update, store } = useWorkspace();
  const [busy, setBusy] = useState(false);
  if (!canArchive(data)) return null;
  const restore = !!project.archived_at;
  const waiting = store.mode === "cloud" && !("archived_at" in project);
  const label = restore ? "Restore" : "Archive";
  async function change() {
    if (!restore && !window.confirm("Archive “" + project.name + "”? Its tasks, tickets and meetings will leave active lists. You can restore it from Archive.")) return;
    setBusy(true);
    try {
      await update("projects", project.id, { archived_at: restore ? null : new Date().toISOString() });
    } finally { setBusy(false); }
  }
  return <button type="button" className={compact ? "inline-grid size-10 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-accent" : "btn-quiet"}
    aria-label={label + " " + project.name} title={waiting ? "Archiving needs the latest workspace database update." : label + " project"} disabled={busy || waiting}
    onClick={e => { e.stopPropagation(); void change(); }}>
    <Icon name={restore ? "back" : "archive"} className="size-4" />
    {!compact && (busy ? "Saving…" : label)}
  </button>;
}
