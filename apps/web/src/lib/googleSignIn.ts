/** Check the configured provider before switching away from local work.
 * Supabase's OAuth endpoint returns a JSON error page when Google is disabled. */
export async function googleSignInStatus(url: string, key: string, request = fetch) {
  try {
    const response = await request(new URL("/auth/v1/settings", url), {
      headers: { apikey: key },
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return "unavailable";
    const settings = await response.json();
    if (settings?.external?.google === true) return "ready";
    if (settings?.external?.google === false) return "disabled";
  } catch {
    // Keep the user in their current workspace on network or configuration errors.
  }
  return "unavailable";
}
