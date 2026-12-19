import { Link } from "react-router-dom";
import { Icon } from "./icons";

const areas = [
  ["folder", "Projects", "/projects", "Progress and deadlines"],
  ["tasks", "Tasks", "/projects?project=all", "Assignments and due dates"],
  ["announcement", "Team Hub", "/meetings", "Announcements and meetings"],
  ["tickets", "QA tickets", "/tickets", "Issues and fixes"],
] as const;

export function WorkspaceLinks() {
  return <nav className="workspace-links" aria-label="Workspace shortcuts">
    {areas.map(([icon, title, href, detail]) => <Link to={href} key={href}>
      <span className="shortcut-icon"><Icon name={icon} className="size-full" /></span>
      <span><strong>{title}</strong><small>{detail}</small></span>
      <i aria-hidden="true">↗</i>
    </Link>)}
  </nav>;
}
