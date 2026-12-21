import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { acceptInvite, createCloudStore, createWorkspace, listWorkspaces, myInvites, type CohivraStore, type WaitingInvite, type Workspace } from "@cohivra/shared";
import { createWebCloudStore } from "@/lib/backend";
import { useWorkspace, WorkspaceProvider } from "@cohivra/shared/react";
import { createWebStore } from "@/lib/local";
import { directSupabase, supabase } from "@/lib/supabase";
import { AccountMenu } from "./AccountMenu";
import { SceneArt, ThemeToggle } from "./Appearance";
import { AuthProvider, LoginScreen, NEXT_KEY, safePath, useAuth, Welcome, type Account } from "./auth";
import { Icon, type IconName } from "./icons";
import { WorkspaceChat } from "./WorkspaceChat";
import { NotificationBell, NotificationsProvider, useNotifications } from "./Notifications";
import { SpacesContext, spaceKey, type Spaces } from "./spaces";
import { DialogStack, Field } from "./ui";

import { usePhone } from "@/lib/usePhone";
import { WorkspaceSearch } from "./WorkspaceSearch";
import { NAV } from "@/lib/navigation";

/** The phone's everyday screens. More holds shortcuts and account controls. */
const confirmRetest = async (title: string) => window.confirm(
  'Did you retest “' + title + '” and confirm the fix? Select OK to mark it done.'
);
const PHONE_NAV: readonly (readonly [string, string, IconName])[] = [
  ["/", "Home", "home"], ["/projects", "Projects", "folder"], ["/announcements", "Team Hub", "announcement"], ["/notifications", "Alerts", "bell"], ["/me", "More", "grid"],
];

/** Pages that work without a workspace and for people who are not signed in: the login page and invitation links. */
const bare = (path: string) => path === "/login" || path === "/welcome" || path.startsWith("/invite/");

export function Shell({ children }: { children: ReactNode }) {
  return <AuthProvider>{supabase ? <CloudGate>{children}</CloudGate> : <PersonalGate>{children}</PersonalGate>}</AuthProvider>;
}

/** No account: the work is saved on this computer and opens straight away. */
function PersonalGate({ children }: { children: ReactNode }) {
  const store = useMemo(() => createWebStore(), []);
  const path = useLocation().pathname;
  if (bare(path)) return <>{children}</>;
  return <Workspaced store={store}>{children}</Workspaced>;
}

function Workspaced({ store, children }: { store: CohivraStore; children: ReactNode }) {
  return (
    <WorkspaceProvider store={store} confirmRetest={confirmRetest} fallback={(error, retry) => (
      <Centered>
        {error ? (
          <>
            <p role="alert" className="mb-3 text-sm text-danger">{error}</p>
            <button className="btn-primary" onClick={retry}>Try again</button>
          </>
        ) : <p className="text-sm text-muted">Opening your work…</p>}
      </Centered>
    )}>
      <NotificationsProvider><Frame>{children}</Frame></NotificationsProvider>
    </WorkspaceProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const path = useLocation().pathname;
  const { data, error, dismissError, sync, refresh, canEdit } = useWorkspace();
  const [dialogs, setDialogs] = useState<HTMLDialogElement[]>([]);
  const activeDialog = dialogs.at(-1);
  const { account } = useAuth();
  const [query] = useSearchParams();
  const { unread } = useNotifications();
  const phone = usePhone();
  const matches = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`) || (href === "/meetings" && path.startsWith("/documents/")));
  const inDocuments = matches("/documents") || (path === "/meetings" && query.get("view") === "documents");
  const inHub = matches("/announcements") || (matches("/meetings") && !inDocuments);
  const matched = inDocuments ? -1 : PHONE_NAV.findIndex(([href]) => inHub ? href === "/announcements" : matches(href));
  const phoneCurrent = matched < 0 ? PHONE_NAV.length - 1 : matched;
  const view = query.get("view");
  const project = query.get("project");
  function workLink(href: string) {
    if (!project || project === "all") return href;
    const scope = "?project=" + encodeURIComponent(project);
    if (path === "/projects" && href === "/timeline") return "/timeline" + scope;
    if (path === "/timeline" && href === "/projects?project=all") return "/projects" + scope;
    return href;
  }
  const page = data.pages.find(p => path === "/documents/" + p.id);
  const active = path === "/projects" ? query.has("archive") ? "Archive"
    : view !== "overview" && (query.has("project") || query.has("status") || query.has("due")) ? "Tasks" : "Projects"
    : inHub || path.endsWith("/minutes") ? "Team Hub"
    : path === "/meetings" ? "Documents"
    : matches("/documents") ? page?.kind === "mom" ? "Team Hub" : "Documents"
    : matches("/tasks") ? "Tasks"
    : NAV.flatMap(([, items]) => [...items]).find(([href]) => matches(href))?.[1] ?? "Workspace";
  const tabs = PHONE_NAV.map(([href, label, icon], i) => (
    <Link key={href} to={href} aria-current={i === phoneCurrent ? "page" : undefined}
      className={`pressable relative flex h-[var(--tabbar-height)] min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${i === phoneCurrent ? "text-accent" : "text-muted"}`}>
      <span className="relative">
        <Icon name={icon} className="size-6" />
        {href === "/notifications" && unread > 0 && <span aria-hidden="true" className="tabular absolute -right-2 -top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[0.625rem] font-bold leading-4 text-white">{unread > 99 ? "99+" : unread}</span>}
      </span>
      <span className="px-1 whitespace-nowrap">{label}{href === "/notifications" && unread > 0 && <span className="sr-only">, {unread} unread</span>}</span>
    </Link>
  ));
  const navLink = ([href, label, icon]: (typeof NAV)[number][1][number]) => (
    <Link key={href} to={workLink(href)} aria-current={active === label ? "page" : undefined}
      data-overflow={NAV[1][1].some(([url]) => url === href) || undefined}>
      <Icon name={icon} /><span>{label}</span>
    </Link>
  );
  const moreActive = NAV[2][1].some(([, label]) => label === active);
  const feedback = error ? (
    <div role="alert" className="workspace-feedback">
      <Icon name="alert" className="mt-0.5 size-5 text-danger" />
      <span>{/^(?:(?:internal )?server error|(?:typeerror: )?(?:failed to fetch|network request failed|load failed|networkerror when attempting to fetch resource))[.!]?$/i.test(error.trim())
        ? "Cohivra couldn't confirm the change. Check your connection and review the latest value before trying again." : error}</span>
      <button type="button" aria-label="Dismiss" onClick={dismissError}><Icon name="close" className="size-4" /></button>
    </div>
  ) : sync === "stale" ? (
    <div role="status" className="workspace-feedback">
      <span>Updates unavailable. Check your connection.</span>
      <button type="button" className="text-link" onClick={() => void refresh()}>Retry sync</button>
    </div>
  ) : null;
  return (
    <DialogStack.Provider value={setDialogs}>
    <div className="work-shell">
      <SceneArt />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-surface focus:p-2">Skip to content</a>

      <header className="studio-top hidden md:flex">
          <Link to="/" className="brand">Cohivra</Link>
          <nav className="studio-nav" aria-label="Main">
            {NAV[0][1].map(navLink)}
            {NAV[1][1].map(navLink)}
            <details className="nav-more" key={path + query.toString()} data-active={moreActive || undefined}
              onBlur={e => {if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;}}
              onKeyDown={e => {
                if (e.key === "Escape") {
                  e.currentTarget.open = false;
                  e.currentTarget.querySelector("summary")?.focus();
                }
              }}>
              <summary>More <Icon name="down" /></summary>
              <div>
                {NAV[1][1].map(navLink)}
                {NAV[2][1].map(navLink)}
              </div>
            </details>
          </nav>
          {!phone && <WorkspaceSearch shortcutOnly />}
          <ThemeToggle />
          {!phone && <WorkspaceChat key={data.workspace.id} />}
          <NotificationBell />
          <div className="studio-profile">
            <AccountMenu subtitle={data.members.find(m => m.user_id === data.userId)?.position || data.workspace.name} />
            {!account && <div className="studio-identity"><span>{data.workspace.name}</span><small>Saved on this device</small></div>}
          </div>
      </header>
      <div className="min-w-0">
      <main id="main" tabIndex={-1}>
        {!canEdit && <p className="mb-4 rounded-2xl bg-sunken px-4 py-3 text-sm">You can look at this work but not change it.</p>}
        {children}
      </main>
      </div>

      {!error && sync === "saving" && <div role="status" className="workspace-feedback">Saving…</div>}
      {activeDialog && feedback ? createPortal(feedback, activeDialog) : feedback}
      <nav aria-label="Main" style={{ viewTransitionName: "app-tabs" }} className="material fixed inset-x-0 bottom-0 z-30 border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="relative grid grid-cols-[repeat(5,minmax(max-content,1fr))]">
          <span aria-hidden="true" className="slider inset-x-0 top-1 h-[calc(var(--tabbar-height)-0.5rem)] px-1" style={{ gridColumn: `${phoneCurrent + 1} / span 1` }}>
            <span className="block h-full rounded-xl bg-accent-soft" />
          </span>
          {tabs}
        </div>
      </nav>
    </div>
    </DialogStack.Provider>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center p-5"><div className="rise w-full max-w-sm text-center">{children}</div></div>;
}

// ---- Online mode ------------------------------------------------------------------------------------------------

function CloudGate({ children }: { children: ReactNode }) {
  const { account } = useAuth();
  const path = useLocation().pathname;
  if (account === undefined) return <Centered><p role="status" className="text-sm text-muted">Checking your session…</p></Centered>;
  if (!account) {
    // Private pages are not shown to signed-out people: they are sent to log in and come back to the page they asked for.
    if (bare(path)) return <>{children}</>;
    if (path === "/") return <Welcome />;
    return <SendToLogin />;
  }
  return <SignedIn account={account}>{children}</SignedIn>;
}

function SendToLogin() {
  const navigate = useNavigate();
  useEffect(() => {
    const here = `${window.location.pathname}${window.location.search}`;
    navigate(`/login?next=${encodeURIComponent(here)}`, { replace: true });
  }, [navigate]);
  return <Centered><p role="status" className="text-sm text-muted">Taking you to log in…</p></Centered>;
}

function SignedIn({ account, children }: { account: Account; children: ReactNode }) {
  const navigate = useNavigate();
  const path = useLocation().pathname;
  // A person who logged in from an invitation or a private link goes back to it.
  useEffect(() => {
    const next = window.sessionStorage.getItem(NEXT_KEY);
    if (next) { window.sessionStorage.removeItem(NEXT_KEY); navigate(safePath(next), { replace: true }); }
  }, [navigate]);
  if (bare(path)) return <>{children}</>;
  return <WorkspaceGate key={account.userId} account={account}>{children}</WorkspaceGate>;
}

/** A person can own one workspace and belong to others. They pick one; the choice is remembered on this device. */
function WorkspaceGate({ account, children }: { account: Account; children: ReactNode }) {
  const [spaces, setSpaces] = useState<Workspace[]>();
  const [invites, setInvites] = useState<WaitingInvite[]>([]);
  const [chosen, setChosen] = useState<string | null>(() => window.localStorage.getItem(spaceKey(account.userId)));
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [list, waiting] = await Promise.all([listWorkspaces(supabase!), myInvites(supabase!)]);
      setSpaces(list);
      setInvites(waiting);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => {
    let gone = false;
    void Promise.all([listWorkspaces(supabase!), myInvites(supabase!)]).then(
      ([list, waiting]) => { if (!gone) { setSpaces(list); setInvites(waiting); } },
      (e: Error) => { if (!gone) setError(e.message); },
    );
    return () => { gone = true; };
  }, []);

  const current = spaces?.find((w) => w.id === chosen) ?? spaces?.[0];
  const choose = useCallback((id: string) => { window.localStorage.setItem(spaceKey(account.userId), id); setChosen(id); }, [account.userId]);
  const create = useCallback(async (name: string) => { const id = await createWorkspace(supabase!, name); await load(); choose(id); }, [load, choose]);
  const accept = useCallback(async (token: string) => { const joined = await acceptInvite(supabase!, token); await load(); choose(joined.workspace_id); }, [load, choose]);
  const store = useMemo(() => {
    if (!current) return null;
    const connect = directSupabase ? createCloudStore : createWebCloudStore;
    return connect(supabase!, current, account.userId);
  }, [current, account.userId]);
  const value = useMemo<Spaces | null>(() => (current && spaces ? { spaces, current, invites, choose, create, accept } : null), [spaces, current, invites, choose, create, accept]);

  if (store && value) {
    // Keyed by workspace, so switching starts a clean view of the other workspace.
    return <SpacesContext.Provider value={value}><Workspaced key={current!.id} store={store}>{children}</Workspaced></SpacesContext.Provider>;
  }
  if (!spaces) return <Centered><p role={error ? "alert" : "status"} className={`text-sm ${error ? "text-danger" : "text-muted"}`}>{error || "Loading your workspaces…"}</p>{error && <button className="btn-primary mt-3" onClick={() => { setError(""); void load(); }}>Try again</button>}</Centered>;
  return <Onboarding account={account} invites={invites} create={create} accept={accept} />;
}

/** The first screen for someone with no workspace yet: start their own, or join one they were invited to. */
function Onboarding({ account, invites, create, accept }: { account: Account; invites: WaitingInvite[]; create(name: string): Promise<void>; accept(token: string): Promise<void> }) {
  const { signOut } = useAuth();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(work: () => Promise<void>) {
    setBusy(true); setError("");
    try { await work(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="rise entry-panel space-y-8">
        <div>
          <h1 className="text-[1.75rem] font-bold leading-tight tracking-[-0.02em]">Welcome, {account.name.split(" ")[0]}</h1>
          <p className="mt-1 text-[0.9375rem] text-muted">Signed in as {account.email}. How would you like to start?</p>
        </div>
        {invites.length > 0 && (
          <section aria-label="Invitations">
            <h2 className="mb-1 text-lg font-bold tracking-[-0.015em]">Join a project</h2>
            <ul className="group-list">
              {invites.map((i) => (
                <li key={i.token} className="flex min-h-14 items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[0.9375rem] font-semibold">{i.workspace_name}</span><span className="block text-[0.8125rem] text-muted">You were invited as {i.role === "viewer" ? "a viewer" : i.role}</span></span>
                  <button className="btn-primary" disabled={busy} onClick={() => void run(() => accept(i.token))}>Accept</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void run(() => create(name)); }} className="space-y-3">
          <h2 className="text-lg font-bold tracking-[-0.015em]">Manage your own workspace</h2>
          <p className="text-[0.9375rem] text-muted">You become its owner. Add projects, tasks and meetings, then invite your team.</p>
          <Field label="Workspace name"><input className="field" required maxLength={80} placeholder="For example, Field study team" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <button className="btn-primary w-full" disabled={busy || !name.trim()}>Create workspace</button>
        </form>
        {invites.length === 0 && <p className="text-sm text-muted">Were you invited by someone? Open the invitation link they sent you, and you will come back here to accept it.</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="button" className="btn-quiet w-full" onClick={() => void signOut()}>Sign out</button>
      </div>
    </div>
  );
}

export { LoginScreen };
