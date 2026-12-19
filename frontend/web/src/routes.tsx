import { lazy, Suspense, useLayoutEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";

const Home = lazy(() => import("./app/page"));
const Welcome = lazy(() => import("./app/welcome/page"));
const Login = lazy(() => import("./app/login/page"));
const Invite = lazy(() => import("./app/invite/[token]/page"));
const Calendar = lazy(() => import("./app/calendar/page"));
const Document = lazy(() => import("./app/documents/[id]/page"));
const Me = lazy(() => import("./app/me/page"));
const Meetings = lazy(() => import("./app/meetings/page"));
const Meeting = lazy(() => import("./app/meetings/[id]/page"));
const Minutes = lazy(() => import("./app/meetings/[id]/minutes/page"));
const Notifications = lazy(() => import("./app/notifications/page"));
const Announcements = lazy(() => import("./app/announcements/page"));
const Projects = lazy(() => import("./app/projects/page"));
const Reports = lazy(() => import("./app/reports/page"));
const Settings = lazy(() => import("./app/settings/page"));
const Tasks = lazy(() => import("./app/tasks/page"));
const Task = lazy(() => import("./app/tasks/[id]/page"));
const Team = lazy(() => import("./app/team/page"));
const Tickets = lazy(() => import("./app/tickets/page"));
const Ticket = lazy(() => import("./app/tickets/[id]/page"));

function DocumentsRedirect() {
  const [params] = useSearchParams();
  const query = new URLSearchParams({ view: "documents" });
  const project = params.get("project");
  if (project) query.set("project", project);
  return <Navigate replace to={"/meetings?" + query} />;
}

function MinutesRedirect() {
  const { id } = useParams();
  return <Navigate replace to={"/meetings/" + encodeURIComponent(id!) + "/minutes"} />;
}

export function AppRoutes() {
  const { pathname } = useLocation();
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <Suspense fallback={<p role="status" className="p-6 text-muted">Loading…</p>}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/login" element={<Login />} />
        <Route path="/invite/:token" element={<Invite />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/documents" element={<DocumentsRedirect />} />
        <Route path="/documents/:id" element={<Document />} />
        <Route path="/documents/minutes/:id" element={<MinutesRedirect />} />
        <Route path="/library" element={<Navigate replace to="/" />} />
        <Route path="/me" element={<Me />} />
        <Route path="/meetings" element={<Meetings />} />
        <Route path="/meetings/:id" element={<Meeting />} />
        <Route path="/meetings/:id/minutes" element={<Minutes />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/announcements" element={<Announcements />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/timeline" element={<Projects timeline />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/tasks/:id" element={<Task />} />
        <Route path="/team" element={<Team />} />
        <Route path="/tickets" element={<Tickets />} />
        <Route path="/tickets/:id" element={<Ticket />} />
        <Route path="*" element={<p>Page not found. <Link className="underline" to="/">Go to dashboard</Link></p>} />
      </Routes>
    </Suspense>
  );
}
