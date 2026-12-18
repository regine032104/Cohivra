import { MemberAvatar } from "@/components/MemberAvatar";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "@/components/icons";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { formatBytes, formatDateTime, PRIORITIES, priorityLabel, type Priority } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { useAuth } from "@/components/auth";
import { ProfileSettings } from "@/components/ProfileSettings";
import { Field, SectionTitle } from "@/components/ui";
import { NotificationSettings, WorkspaceZone } from "@/components/NotificationSettings";
import { supabase } from "@/lib/supabase";
import { dateKey, preferenceKey, workspaceDefaults } from "@/lib/workspaceDefaults";
import { canArchive } from "@/lib/projectArchive";

const groups = [
  { label: "Account", icon: "user", pages: [["profile", "My profile"], ["security", "Security"]] },
  { label: "Preferences", icon: "settings", pages: [["appearance", "Display"], ["notifications", "Notifications"]] },
  { label: "Workspace & team", icon: "team", pages: [["general", "General"], ["members", "Members & roles"], ["activity", "Activity log"]] },
  { label: "Work defaults", icon: "tasks", pages: [["projects", "Projects & tasks"], ["qa", "QA tickets"], ["meetings", "Meetings"]] },
  { label: "Files & sharing", icon: "folder", pages: [["documents", "Documents & storage"], ["share", "Sharing"]] },
] as const;

// Preserve bookmarks from the former flat settings list.
const aliases = new Map([
  ["preferences", "appearance"], ["tasks", "projects"], ["storage", "documents"],
  ["danger", "general"], ["integrations", "security"],
]);

export function SettingsLayout({ appearance, share, backup }: { appearance: ReactNode; share: ReactNode; backup: ReactNode }) {
  const hash = useLocation().hash.slice(1);
  const page = aliases.get(hash) ?? hash;
  const navigate = useNavigate();
  const group = groups.find(g => g.pages.some(([id]) => id === page)) ?? groups[0];
  const [current, title] = group.pages.find(([id]) => id === page) ?? group.pages[0];
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [current]);
  const content: Record<typeof current, ReactNode> = {
    profile: <ProfileSettings />, security: <Security />,
    appearance: <>{appearance}<DateFormat /></>, notifications: <NotificationSettings />,
    general: <><Defaults section="general" title="Workspace" /><WorkspaceZone /><ProjectArchive /></>,
    members: <Members />, activity: <Activity />,
    projects: <Defaults section="projects" title={title} />,
    qa: <Defaults section="qa" title={title} />,
    meetings: <Defaults section="meetings" title={title} />,
    documents: <><Defaults section="documents" title="Documents" /><Storage>{backup}</Storage></>,
    share,
  };
  return <div className="settings-layout">
    <nav className="settings-groups" aria-label="Settings sections">
      {groups.map(g => <Link key={g.label} to={"#" + g.pages[0][0]} aria-current={g === group ? "true" : undefined}>
        <Icon name={g.icon} className="size-4" />{g.label}
      </Link>)}
    </nav>
    <div className="settings-picker">
      <select className="field" aria-label="Settings section" value={group.pages[0][0]} onChange={e => navigate("#" + e.target.value)}>
        {groups.map(g => <option key={g.label} value={g.pages[0][0]}>{g.label}</option>)}
      </select>
    </div>
    <div className="min-w-0">
      <nav className="settings-pages" aria-label={group.label}>
        {group.pages.map(([id, label]) => <Link key={id} to={"#" + id} aria-current={current === id ? "page" : undefined}>{label}</Link>)}
      </nav>
      <div className="settings-stack space-y-4 min-w-0 [&>section:only-child>h2:first-child]:sr-only" key={current}>
        {content[current]}
      </div>
    </div>
  </div>;
}

function Security() {
  const { account, signOut } = useAuth();
  const [message, setMessage] = useState("");
  async function endOthers() {
    if (!supabase || !confirm("Sign out of Cohivra on your other devices?")) return;
    const { error } = await supabase.auth.signOut({ scope: "others" });
    setMessage(error?.message ?? "Other sessions will end when their current access expires.");
  }
  return <section><SectionTitle>Security</SectionTitle>
    {account ? <div className="space-y-4">
      <p className="text-sm text-muted">Google manages your password, two-step verification and Google device sessions.</p>
      <a className="btn-quiet" href="https://myaccount.google.com/security" rel="noreferrer" target="_blank">Google security settings ↗</a>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-quiet" onClick={() => void signOut()}>Sign out</button>
        <button type="button" className="btn-quiet" onClick={endOthers}>Sign out of other Cohivra sessions</button>
      </div>
      <p role="status">{message}</p>
    </div> : <p>This workspace is stored in your browser. Use your device lock to protect it.</p>}
  </section>;
}

function DateFormat() {
  const { data } = useWorkspace();
  const key = dateKey(data.userId);
  const [format, setFormat] = useState(() => localStorage.getItem(key) || "");
  return <section>
    <Field label="Date format for project and QA deadlines"><select className="field" value={format} onChange={e => { localStorage.setItem(key, e.target.value); setFormat(e.target.value); }}>
        <option value="">Device default</option><option value="month">Dec 19, 2026</option><option value="day">19 Dec 2026</option><option value="iso">2026-12-19</option>
      </select></Field>
  </section>;
}

function Members() {
  const { data } = useWorkspace();
  return <section><SectionTitle>Members &amp; roles</SectionTitle>
    {data.members.map(m => <div className="studio-row" key={m.id}><MemberAvatar userId={m.user_id} /><span className="flex-1">{m.full_name}</span><span className="text-sm capitalize text-muted">{m.role}</span></div>)}
    <Link to="/team" className="btn-quiet mt-4">Manage team and invitations →</Link>
  </section>;
}

function Defaults({ section, title }: { section: "general" | "projects" | "qa" | "meetings" | "documents"; title: string }) {
  const { data, refresh } = useWorkspace();
  const { workspace } = data;
  const role = data.members.find(m => m.user_id === data.userId)?.role;
  const manager = role === "owner" || role === "admin";
  const waiting = !!supabase && !("web_settings" in workspace);
  const allowed = manager && !waiting;
  const [name, setName] = useState(workspace.name);
  const [prefs, setPrefs] = useState(() => workspaceDefaults(workspace));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function save() {
    if (!allowed || busy) return;
    setBusy(true);
    try {
      if (supabase) {
        const patch = { web_settings: prefs, ...(section === "general" ? { name: name.trim() } : {}) };
        const { error } = await supabase.from("workspaces").update(patch).eq("id", workspace.id).select("id").single();
        if (error) throw new Error(error.code === "PGRST204" ? "Workspace defaults need the latest database update." : error.message);
        await refresh();
      } else {
        localStorage.setItem(preferenceKey(workspace), JSON.stringify(prefs));
      }
      setNote("Changes saved.");
    } catch (err) { setNote(err instanceof Error ? err.message : "Unable to save changes."); }
    finally { setBusy(false); }
  }
  const template = (label: string, field: "projectTemplate" | "description" | "taskTemplate" | "ticketTemplate" | "agenda") =>
    <Field label={label}><textarea className="field min-h-28" maxLength={500} value={prefs[field]} onChange={e => setPrefs({ ...prefs, [field]: e.target.value })} /></Field>;
  const priority = (field: "ticketPriority" | "taskPriority") =>
    <Field label={field === "taskPriority" ? "Default task priority" : "Default ticket priority"}><select className="field" value={prefs[field]} onChange={e => setPrefs({ ...prefs, [field]: e.target.value as Priority })}>
      {PRIORITIES.map(id => <option key={id} value={id}>{priorityLabel(id)}</option>)}
    </select></Field>;
  return <section><SectionTitle>{title}</SectionTitle>
    <form onSubmit={e => { e.preventDefault(); void save(); }} onChange={() => setNote("")}>
      <fieldset disabled={!allowed || busy} className="space-y-4">
        {section === "general" && <>
          <Field label="Workspace name"><input required disabled={!supabase} className="field" maxLength={80} value={name} onChange={e => setName(e.target.value)} /></Field>
          {template("Workspace description", "description")}
        </>}
        {section === "projects" && <>
          <div className="grid gap-3 lg:grid-cols-2">
            {template("Project description template", "projectTemplate")}
            {template("Task description template", "taskTemplate")}
          </div>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Initial task status"><select className="field" value={prefs.taskStatus} onChange={e => setPrefs({ ...prefs, taskStatus: e.target.value === "backlog" ? "backlog" : "todo" })}>
            <option value="todo">To do</option><option value="backlog">Later</option>
          </select></Field>{priority("taskPriority")}</div>
          <p className="text-sm text-muted">Tasks added directly to a <Link to="/projects?project=all&view=kanban" className="underline">board</Link> column use that column’s status.</p>
        </>}
        {section === "meetings" && <>
          <Field label="Default duration (minutes)"><input type="number" min="1" max="1440" className="field" required value={prefs.duration || ""} onChange={e => setPrefs({ ...prefs, duration: Number(e.target.value) })} /></Field>
          {template("Agenda template", "agenda")}
          <Link className="btn-quiet" to="/meetings?view=minutes">Meeting minutes →</Link>
        </>}
        {section === "qa" && <>{priority("ticketPriority")}{template("Issue and requested fix template", "ticketTemplate")}</>}
        {section === "documents" && <>
          <Field label="Default folder view"><select className="field" value={prefs.layout} onChange={e => setPrefs({ ...prefs, layout: e.target.value === "list" ? "list" : "grid" })}>
            <option value="grid">Grid</option><option value="list">List</option>
          </select></Field>
          <p className="text-sm text-muted">Choose an export format in the document editor’s File menu. QA tickets export as PDF.</p>
        </>}
        {allowed && <button className="btn-primary" disabled={!name.trim()}>{busy ? "Saving…" : "Save changes"}</button>}
      </fieldset>
      {!allowed && <p className="mt-3 text-sm text-muted">{manager ? "Saving defaults requires the latest workspace database update." : "Only the workspace owner or an admin can change defaults."}</p>}
      <p role="status" className="mt-2 text-sm">{note}</p>
    </form>
  </section>;
}

function Activity() {
  const { data } = useWorkspace();
  const items = [
    ...data.tasks.map(t => ({ title: t.title, at: t.created_at, action: t.type === "bug" ? "Ticket created" : "Task created" })),
    ...data.pages.map(p => ({ title: p.title, at: p.updated_at, action: "Document updated" })),
    ...data.projects.filter(p => p.archived_at).map(p => ({ title: p.name, at: p.archived_at!, action: "Project archived" })),
  ].sort((a,b) => b.at.localeCompare(a.at)).slice(0,20);
  return <section><SectionTitle>Activity log</SectionTitle>
    <p className="text-sm text-muted">Recent changes from current records. Deleted items and sign-ins are excluded.</p>
    {items.length ? <ol className="settings-activity mt-2 text-sm text-muted">
      {items.map((item,i) => <li key={i}>
        <span className="text-ink font-medium">{item.title}</span>
        <span>{item.action}</span>
        <time dateTime={item.at}>{formatDateTime(item.at)}</time>
      </li>)}
    </ol> : <p className="mt-4">No recent activity.</p>}
  </section>;
}

function Storage({ children }: { children: ReactNode }) {
  const { data } = useWorkspace();
  return <>
    <section><SectionTitle>Storage</SectionTitle>
      <div className="studio-row justify-between"><span>{data.documents.length} uploaded files</span><strong>{formatBytes(data.documents.reduce((n, file) => n + file.size_bytes, 0))}</strong></div>
      <p className="mt-2 text-sm text-muted">Excludes text and images embedded in the editor.</p>
      <Link to="/documents" className="btn-quiet mt-4">Manage files →</Link>
    </section>
    {children}
  </>;
}

function ProjectArchive() {
  const { data } = useWorkspace();
  return <section>
    <SectionTitle>Project archive</SectionTitle>
    <p className="mb-4 text-sm text-muted">{canArchive(data) ? "Archive individual projects in Projects. You can restore them at any time." : "Only the workspace owner can archive and restore projects."}</p>
    <Link to="/projects?archive=1" className="btn-quiet">View archive →</Link>
  </section>;
}
