import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { canPublish, formatDateTime } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { CreateMenu } from "./HomeCreate";
import { NewMeeting } from "./CreationForms";
import { Modal } from "./ui";
import "./team-hub.css";

type HubTab = "announcements" | "meetings" | "minutes";
type Props = {
  tab: HubTab;
  project?: string;
  calendar?: ReactNode;
  compose?: () => void;
  onMeeting?: () => void;
};

export function TeamHubHeader({ tab, project = "", calendar, compose, onMeeting }: Props) {
  const { data, canEdit } = useWorkspace();
  const [dialog, setDialog] = useState<"meeting" | "minutes" | null>(null);
  const navigate = useNavigate();
  const manager = canPublish(data);
  const scope = project ? "project=" + encodeURIComponent(project) : "";
  const tabs = [
    ["announcements", "Announcements", "/announcements"],
    ["meetings", "Meetings", "/meetings" + (scope ? "?" + scope : "")],
    ["minutes", "Meeting minutes", "/meetings?view=minutes" + (scope ? "&" + scope : "")],
  ] as const;
  return <>
    <header className="hub-header">
      <h1>Team Hub</h1>
      <nav aria-label="Team Hub sections">
        {tabs.map(([key, label, path]) => <Link key={key} to={path} aria-current={tab === key ? "page" : undefined}>
          {key === "minutes" ? <><span className="hidden sm:inline">Meeting minutes</span><span className="sm:hidden">Minutes</span></> : label}
        </Link>)}
      </nav>
      <div className="hub-actions">
        {canEdit && <CreateMenu actions={[
          ...(manager ? [{ id: "post", label: "New announcement", icon: "announcement" } as const] : []),
          { id: "meeting", label: "New meeting", icon: "meetings" },
          { id: "minutes", label: "New meeting minutes", icon: "documents" },
        ]} onSelect={id => {
          if (id === "post") {
            if (compose) compose();
            else navigate("/announcements", { state: { compose: true } });
          } else if (id === "meeting" && onMeeting) onMeeting();
          else setDialog(id);
        }} />}
        {calendar}
      </div>
    </header>
    {dialog === "meeting" && <NewMeeting projectId={project} onClose={() => setDialog(null)} />}
    {dialog === "minutes" && <Modal title="New meeting minutes" onClose={() => setDialog(null)}>{() => {
      const recorded = new Set(data.pages.filter(p => p.kind === "mom").map(p => p.meeting_id));
      const meetings = data.meetings.filter(m => (!project || m.project_id === project) && m.status !== "cancelled" && !recorded.has(m.id));
      return meetings.length ? <><p className="text-sm text-muted">Choose a meeting without minutes.</p>
        {meetings.map(m => <Link key={m.id} className="studio-row justify-between" to={"/meetings/" + m.id + "/minutes"}>
          {m.title}<span className="text-xs text-muted">{formatDateTime(m.starts_at)}</span>
        </Link>)}</> : <p>No meetings need minutes. <button className="text-link" onClick={() => setDialog("meeting")}>New meeting</button></p>;
    }}</Modal>}
  </>;
}
