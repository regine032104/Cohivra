import { PageTools } from "./ui";
import type { ReactNode } from "react";
import { WorkspaceSearch } from "./WorkspaceSearch";

export function DashboardHeader({ now, children }: { now: Date; children?: ReactNode }) {
  return <PageTools><header className="dashboard-header">
    <WorkspaceSearch projectWork />
    <div className="dashboard-titles">
      <h1>Today</h1>
      <p>{now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</p>
    </div>
    {children && <div className="dashboard-actions">{children}</div>}
  </header></PageTools>;
}
