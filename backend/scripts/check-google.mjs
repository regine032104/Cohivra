// Start each client flow without visiting the account chooser or opening a user session.
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";

function settings(path) {
  const file = new URL("../../" + path, import.meta.url);
  return { ...(existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {}), ...process.env };
}
const web = settings("frontend/web/.env.local");
const mobile = settings("apps/mobile/.env.local");
const project = web.VITE_SUPABASE_URL ?? web.NEXT_PUBLIC_SUPABASE_URL;
const website = process.env.COHIVRA_WEB_ORIGIN || "http://localhost:4000";
const origin = new URL(website);
if (origin.origin !== website || (origin.protocol !== "https:" && !["http://localhost:4000","http://localhost:3000"].includes(website))) {
  throw new Error("Specify the exact HTTPS website origin or a supported localhost origin.");
}
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(project) || project !== mobile.EXPO_PUBLIC_SUPABASE_URL) {
  throw new Error("The web and Android release settings must target the same hosted Supabase project.");
}
if (mobile.EXPO_PUBLIC_COHIVRA_CLOUD !== "1") throw new Error("Enable Android cloud mode.");

for (const [name, key, redirectTo] of [
  ["Website", web.VITE_SUPABASE_PUBLISHABLE_KEY ?? web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, website],
  ["Android", mobile.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, "cohivra://auth/callback"],
]) {
  if (!key?.startsWith("sb_publishable_")) throw new Error(name + " needs a Supabase publishable key.");
  const settingsResponse = await fetch(project + "/auth/v1/settings", {
    headers: { apikey: key }, redirect: "error", signal: AbortSignal.timeout(12000),
  });
  if (!settingsResponse.ok || (await settingsResponse.json()).external?.google !== true) {
    throw new Error(name + " could not verify the Google provider.");
  }
  const client = createClient(project, key, {
    auth: { flowType:"pkce", persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
  });
  const { data, error } = await client.auth.signInWithOAuth({
    provider:"google", options:{ redirectTo, skipBrowserRedirect:true, queryParams:{prompt:"select_account"} },
  });
  if (error || !data.url) throw new Error(name + " could not start Google login.");
  const request = new URL(data.url);
  if (request.origin !== project || request.searchParams.get("redirect_to") !== redirectTo ||
      request.searchParams.get("code_challenge_method")?.toLowerCase() !== "s256") {
    throw new Error(name + " sent unexpected callback or PKCE settings.");
  }
  const response = await fetch(request, { redirect:"manual", signal:AbortSignal.timeout(12000) });
  const google = new URL(response.headers.get("location") || "/", project);
  if (![302,303,307].includes(response.status) || google.origin !== "https://accounts.google.com" ||
      google.searchParams.get("redirect_uri") !== project + "/auth/v1/callback" ||
      !google.searchParams.get("client_id")?.endsWith(".apps.googleusercontent.com")) {
    throw new Error(name + " did not reach the expected Google OAuth redirect.");
  }
  console.log(name, "passed provider and Google redirect checks for", redirectTo);
}
console.log("A real sign-in is still needed to verify the return URL, session and workspace access.");
