import { recentAnnouncements } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { Link } from "react-router-dom";
import { Icon } from "./icons";

export function AnnouncementPreview() {
  const { data } = useWorkspace();
  const [latest] = recentAnnouncements(data);
  if (!latest) return null;
  return <Link to="/announcements" state={{ fromHome: true }}
    className="group-list mb-5 flex items-center gap-3 px-4 py-3 hover:bg-sunken">
    <Icon name="announcement" className="size-5 shrink-0 text-accent" />
    <div className="min-w-0 flex-1">
      <span className="text-xs font-semibold text-accent">Announcements</span>
      <p className="truncate font-semibold">{latest.title}</p>
    </div>
    <Icon name="forward" className="size-4 shrink-0 text-muted" />
  </Link>;
}
