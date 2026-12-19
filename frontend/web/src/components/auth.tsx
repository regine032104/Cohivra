import { Link } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Laptop, LockKeyhole, UserRound } from "lucide-react";
import { WorkspaceLinks } from "./WorkspaceLinks";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { syncGoogleIdentity } from "@cohivra/shared";
import { checkGoogle, chooseMode, cloudAvailable, googleSettings, onlineByFlag, supabase } from "@/lib/supabase";
import { SceneArt, ThemeToggle } from "./Appearance";
import "./login.css";

import { AuthContext, useAuth, type Auth, type Account } from "./authContext";
export { useAuth, type Account } from "./authContext";

export const NEXT_KEY = "cohivra.next";
const AUTO_KEY = "cohivra.autogoogle";
const PASSWORD_LOGIN = import.meta.env.VITE_PASSWORD_LOGIN === "1";
const GMAIL = /^[^@\s]+@gmail\.com$/i;

/** Only paths inside this app are followed after signing in, never another website. */
export const safePath = (value: string | null | undefined) => (value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/");

function readableError(code: string | null, description: string | null): string {
  const text = `${code ?? ""} ${description ?? ""}`.toLowerCase();
  if (text.includes("access_denied") || text.includes("cancel")) return "Sign-in was cancelled. You can try again when you are ready.";
  if (text.includes("database error saving new user") || text.includes("gmail")) return "That Google account cannot be used. Cohivra accepts verified Gmail accounts only.";
  if (text.includes("expired")) return "That sign-in link has expired. Please log in again.";
  if (text.includes("provider is not enabled") || text.includes("unsupported provider")) return "Google sign-in is not switched on yet. The owner needs to finish the Google setup in Supabase.";
  return "Sign-in did not finish. Please try again.";
}

/** Google sends a person back with an error in the address when sign-in is cancelled or refused. */
function urlNotice(): string {
  if (typeof window === "undefined") return "";
  const found = new URLSearchParams(`${window.location.search}&${window.location.hash.replace(/^#/, "")}`);
  return found.get("error") || found.get("error_description") ? readableError(found.get("error"), found.get("error_description")) : "";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null | undefined>(supabase ? undefined : null);
  const [notice, setNotice] = useState(urlNotice);
  const leaving = useRef(false);
  const hadSession = useRef(false);

  const signInWithGoogle = useCallback(async (next?: string) => {
    if (!supabase) return;
    setNotice("");
    if (next) window.sessionStorage.setItem(NEXT_KEY, safePath(next));
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin, queryParams: { prompt: "select_account" } },
      });
      if (error) setNotice(readableError(error.name, error.message));
    } catch {
      setNotice("Could not start Google sign-in. Check your connection and try again.");
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    // The message for an error Google sent back is already showing (see urlNotice); take the error out of the address.
    if (urlNotice()) window.history.replaceState(window.history.state, "", window.location.pathname);
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        setAccount(null);
        // Someone pressed Log in while on personal mode: this device just switched, so carry on to Google.
        if (event === "INITIAL_SESSION" && window.sessionStorage.getItem(AUTO_KEY)) {
          window.sessionStorage.removeItem(AUTO_KEY);
          setTimeout(() => void signInWithGoogle(), 0);
        }
        // A session that ends by itself (it expired, or was revoked elsewhere) is explained; signing out on purpose is not.
        if (hadSession.current && !leaving.current) setNotice("Your session ended, so you were signed out. Please log in again.");
        hadSession.current = false;
        leaving.current = false;
        return;
      }
      const email = (session.user.email ?? "").toLowerCase();
      const verified = !!session.user.email_confirmed_at || session.user.user_metadata?.email_verified === true;
      // Cohivra accepts verified Gmail accounts only. The database enforces it for new Google accounts too; this covers the rest.
      if (!PASSWORD_LOGIN && !(GMAIL.test(email) && verified)) {
        setNotice("Cohivra accepts verified Gmail accounts only. Please sign in with a Gmail account.");
        leaving.current = true;
        setTimeout(() => void supabase!.auth.signOut(), 0);
        setAccount(null);
        return;
      }
      hadSession.current = true;
      window.sessionStorage.removeItem(AUTO_KEY);
      const meta = session.user.user_metadata ?? {};
      setAccount({ userId: session.user.id, email, name: (meta.full_name as string) || (meta.name as string) || email.split("@")[0]!, picture: (meta.avatar_url as string) || (meta.picture as string) || undefined });
      // Not awaited here: calling Supabase inside this callback can wait on itself.
      if (event === "SIGNED_IN") setTimeout(() => void syncGoogleIdentity(supabase!), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [signInWithGoogle]);

  const signOut = useCallback(async () => {
    leaving.current = true;
    window.sessionStorage.removeItem(NEXT_KEY);
    await supabase?.auth.signOut();
  }, []);

  const value = useMemo<Auth>(() => ({
    online: !!supabase, available: cloudAvailable, account, notice, clearNotice: () => setNotice(""),
    signInWithGoogle, signOut, goOnline: () => chooseMode(true), goPersonal: () => chooseMode(false),
  }), [account, notice, signInWithGoogle, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Google's own mark, in its own colors, as its brand guidelines ask. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5 shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function GoogleButton({ next, label = "Continue with Google", primary = false }: { next?: string; label?: string; primary?: boolean }) {
  const { signInWithGoogle, online, available, goOnline, clearNotice } = useAuth();
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<"disabled" | "unavailable" | null>(null);
  async function connect() {
    setBusy(true);
    setIssue(null);
    clearNotice();
    try {
      const status = await checkGoogle();
      if (status !== "ready") {
        setIssue(status);
        return;
      }
      if (online) await signInWithGoogle(next);
      else {
        if (next) window.sessionStorage.setItem(NEXT_KEY, safePath(next));
        window.sessionStorage.setItem(AUTO_KEY, "1");
        goOnline();
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="w-full space-y-3">
      <button type="button" disabled={busy || !available} aria-busy={busy}
        className={primary ? "pressable login-primary" : "pressable flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#dadce0] bg-white px-4 text-[0.9375rem] font-medium text-[#3c4043] shadow-sm transition hover:bg-[#f8f9fa] disabled:opacity-60"}
        onClick={connect}>
        {primary ? <span className="login-google"><GoogleMark /></span> : <GoogleMark />}
        {busy ? "Connecting…" : label}
        {primary && <ArrowRight aria-hidden="true" />}
      </button>
      {issue && <div role="alert" className="rounded-xl bg-sunken px-4 py-3 text-sm">
        {issue === "disabled" ? <>
          <p>Google sign-in is disabled for this workspace. The owner needs to enable Google in Supabase, then you can try again.</p>
          {["localhost", "127.0.0.1"].includes(window.location.hostname) &&
            <a href={googleSettings} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold underline">Open Google provider settings</a>}
        </> : "Couldn’t reach the sign-in service. Check your connection and try again."}
      </div>}
    </div>
  );
}

/** The login page. Google is the way in; email and password only appears when the owner switches it on. */
export function LoginScreen({ next }: { next?: string }) {
  const { online, available, notice, clearNotice, goPersonal } = useAuth();
  const password = PASSWORD_LOGIN && online;
  const local = !online || !onlineByFlag;
  return (
    <main className="login-scene">
      <SceneArt />
      <ThemeToggle />
      <div className="login-content">
        <header>
          <Link to="/welcome" className="login-logo login-glass" aria-label="Cohivra home">
            <img src="/cohivra-blue.svg" width="80" height="88" alt="" />
          </Link>
          <h1>Welcome Back</h1>
          <p>Sign in to continue</p>
        </header>
        {notice && (
          <div role="alert" className="rise rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {notice} <button type="button" className="font-semibold underline" onClick={clearNotice}>Dismiss</button>
          </div>
        )}
        {password && <>
          <PasswordForm />
          <div className="login-divider">Or continue with</div>
        </>}
        {available ? <GoogleButton next={next} primary={!password} /> : (
          <p role="alert" className="rounded-2xl bg-sunken px-4 py-3 text-sm">Online sign-in is not set up on this computer yet. The owner needs to fill in the Supabase address and key in <code>frontend/web/.env.local</code>. See docs/SETUP.md.</p>
        )}
        {available && <p className="login-hint">Use your verified Gmail account to access your team workspace.</p>}
        {local && <>
          {available && <div className="login-divider">Or</div>}
          {online
            ? <button type="button" className="login-local login-glass pressable" onClick={goPersonal}><Laptop aria-hidden="true" />Use Cohivra without an account</button>
            : <Link to="/" className="login-local login-glass pressable"><Laptop aria-hidden="true" />Continue on this computer</Link>}
          <p className="login-hint">Local work stays on this device.</p>
        </>}
        <footer>Plan <span>•</span> Collaborate <span>•</span> Deliver</footer>
      </div>
    </main>
  );
}

function PasswordForm() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase!.auth.signInWithPassword(form);
    if (error) setMessage(error.message);
  }
  return (
    <form onSubmit={submit} className="login-form">
      <div className="login-input login-glass">
        <UserRound aria-hidden="true" />
        <input type="email" aria-label="Email" placeholder="Email" spellCheck={false} required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </div>
      <div className="login-input login-glass">
        <LockKeyhole aria-hidden="true" />
        <input type={visible ? "text" : "password"} aria-label="Password" placeholder="Password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>
          {visible ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
        </button>
      </div>
      {message && <p role="alert" className="text-sm text-danger">{message}</p>}
      <button className="login-primary pressable" type="submit">Log in <ArrowRight aria-hidden="true" /></button>
    </form>
  );
}

/** What a signed-out visitor sees first: what Cohivra is, and a visible way in. */
export function Welcome() {
  const { online, account, notice } = useAuth();
  const start = online && !account ? "/login" : "/";
  return <div className="welcome" id="home">
    <SceneArt />
    <header>
      <Link className="brand" to="/">Cohivra</Link>
      <nav aria-label="Explore Cohivra">
        <a href="#home" aria-current="page">Home</a>
        <a href="#features">Features</a>
        <Link to="/meetings?view=documents">Documents</Link>
      </nav>
      <div className="welcome-actions">
        <ThemeToggle />
        <Link className="btn-primary" to={account ? "/" : "/login"}>{account ? "Dashboard" : "Log in"} <span aria-hidden="true">→</span></Link>
      </div>
    </header>
    <main>
      <div className="welcome-hero">
        <div className="welcome-copy">
          <h1>Plan.<br />Collaborate.<br />Deliver.</h1>
          <p>Bring projects, team decisions and QA tickets together in one workspace.</p>
          {notice && <p role="alert">{notice}</p>}
          <Link className="btn-primary" to={start}>{start === "/" ? "Open workspace" : "Get started"} <span aria-hidden="true">→</span></Link>
        </div>
        <section id="features" aria-label="Workspace features">
          <WorkspaceLinks />
        </section>
      </div>
      <footer>
        <Link className="brand" to="/">Cohivra</Link>
        <Link to={account ? "/" : "/login"}>{account ? "Dashboard" : "Log in"} →</Link>
      </footer>
    </main>
  </div>;
}
