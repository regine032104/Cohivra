import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { googleSignInStatus } from "./googleSignIn";
import { websiteFetch } from "./backend";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
// A build-time choice only. Never retry a failed Laravel write on a second transport.
export const directSupabase = import.meta.env.VITE_DIRECT_SUPABASE === "1";
/** Online mode switched on for the whole app by the flag in .env.local. */
export const onlineByFlag = import.meta.env.VITE_COHIVRA_CLOUD === "1";
/** The sign-in service is set up: its address and public key are filled in. */
export const cloudAvailable = !!(url && key);
export const checkGoogle = () => googleSignInStatus(url ?? "", key ?? "");
const projectRef = url?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i)?.[1];
export const googleSettings = projectRef
  ? `https://supabase.com/dashboard/project/${projectRef}/auth/providers?provider=Google`
  : "https://supabase.com/dashboard/project/_/auth/providers?provider=Google";
export const MODE_KEY = "cohivra.mode";

const chosen = typeof window !== "undefined" && window.localStorage.getItem(MODE_KEY) === "online";

/**
 * null means personal mode: no account, everything saved on this device. Online mode is on when the flag is set, or when
 * the person pressed Log in on this device. Either way it needs the address and public key. The public key is safe in
 * the browser; what a person may read or change is decided by the database, not by this app.
 */
export const supabase: SupabaseClient | null = cloudAvailable && (onlineByFlag || chosen)
  ? createClient(url!, key!, {
    global: directSupabase ? undefined : { fetch: websiteFetch(url!) },
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
  : null;

/** Switches between personal mode and online mode on this device, then reloads. Nothing is copied or deleted. */
export function chooseMode(online: boolean) {
  if (online) window.localStorage.setItem(MODE_KEY, "online");
  else window.localStorage.removeItem(MODE_KEY);
  window.location.reload();
}
