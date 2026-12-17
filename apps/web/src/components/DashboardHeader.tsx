import { PageTools } from "./ui";
import type { ReactNode } from "react";
import { WorkspaceSearch } from "./WorkspaceSearch";

export function DashboardHeader({ now, children }: { now: Date; children?: ReactNode }) {
  return <PageTools><header className="dashboard-header">
    <div className="dashboard-titles">
      <h1>{children ? "Today" : "Dashboard"}</h1>
      <p>{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
    </div>
    {children && <div className="dashboard-actions">{children}</div>}
    {children && <WorkspaceSearch />}
  </header></PageTools>;
}
