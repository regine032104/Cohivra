import { WorkspaceChat } from "@/components/WorkspaceChat";
import { MemberAvatar } from "@/components/MemberAvatar";
import { Link } from "react-router-dom";
import { useWorkspace } from "@cohivra/shared/react";
import { useAuth } from "@/components/auth";
import { Icon } from "@/components/icons";
import { useSpaces } from "@/components/spaces";
import { PageHeader, PageTools, PageTransition, SectionTitle } from "@/components/ui";
import { NAV } from "@/lib/navigation";
import { usePhone } from "@/lib/usePhone";

const work = [...NAV[0][1], ...NAV[1][1]].filter(([, label]) => ["Projects", "QA tickets", "Documents"].includes(label));
const groups = [["Project work", work], ["Workspace tools", NAV[2][1]]] as const;
const phoneGroups = [["Quick links", [
  ["/tasks", "Tasks", "tasks"],
  ["/meetings?view=documents", "Documents", "documents"],
  ["/meetings?view=minutes", "Meeting minutes", "list"],
]]] as const;

/** The phone's account screen: who is signed in, which workspace, and the places that are not in the bottom bar. */
export default function Me() {
  const phone = usePhone();
  const { account, online, available, signOut } = useAuth();
  const { data } = useWorkspace();
  const spaces = useSpaces();
  return (
    <PageTransition>
      <PageTools><PageHeader title="More" note={phone ? undefined : "Workspace tools and your account."} /></PageTools>
      <div className="mx-auto max-w-2xl space-y-7">
        {(phone ? phoneGroups : groups).map(([heading, links]) => <section key={heading} aria-label={heading}>
          <SectionTitle>{heading}</SectionTitle>
          <ul className="group-list">
            {links.map(([href, label, icon]) => (
              <li key={href}><Link to={href} className="row"><Icon name={icon} className="size-5 text-muted" /><span className="flex-1 text-[0.9375rem] font-medium">{label}</span><Icon name="forward" className="size-4 text-muted" /></Link></li>
            ))}
          </ul>
        </section>)}

        {phone && <WorkspaceChat key={data.workspace.id} compact />}
        <SectionTitle>Account</SectionTitle>
        {account ? (
          <Link to="/settings#profile" className="group-list flex items-center gap-4 px-4 py-4">
            <MemberAvatar userId={data.userId} large />
            <div className="min-w-0"><p className="truncate text-lg font-semibold">{data.members.find(m => m.user_id === data.userId)?.full_name || account.name}</p><p className="truncate text-sm text-muted">{account.email}</p></div>
            <Icon name="forward" className="ml-auto size-4 shrink-0 text-muted" />
          </Link>
        ) : (
          <div className="group-list px-4 py-4">
            <Link to="/settings#profile" className="row"><MemberAvatar userId={data.userId} /><span className="flex-1">My profile</span><Icon name="forward" className="size-4 text-muted" /></Link>
            <p className="text-[0.9375rem] font-semibold">{online ? "You are not logged in" : "Saved on this device only"}</p>
            <p className="mt-1 text-sm text-muted">Log in with Gmail to keep your work online, get reminders on every device and join a team.</p>
            <Link to="/login" className="btn-primary mt-3 w-full">Log in</Link>
            {!available && <p className="mt-2 text-[0.8125rem] text-muted">Online sign-in is not set up yet.</p>}
          </div>
        )}

        {spaces && (
          <section aria-label="Workspaces">
            <SectionTitle>Workspace</SectionTitle>
            <ul className="group-list">
              {spaces.spaces.map((w) => (
                <li key={w.id}>
                  <button type="button" aria-pressed={w.id === spaces.current.id} className="row w-full text-left" onClick={() => spaces.choose(w.id)}>
                    <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium">{w.name}</span>
                    {w.id === spaces.current.id && <Icon name="check" className="size-4 text-accent" />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {online && account && <button type="button" className="btn-quiet w-full" onClick={() => void signOut()}><Icon name="signOut" className="size-4" />Sign out</button>}
        <p className="text-center text-[0.8125rem] text-muted">{online ? data.workspace.name : "Cohivra"}</p>
      </div>
    </PageTransition>
  );
}
