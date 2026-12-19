import type { SupabaseClient } from "@supabase/supabase-js";
import { createCloudStore, type CohivraStore, type Snapshot, type Workspace } from "@cohivra/shared";

type ProjectReport = { statuses: Record<string, number>; resolved: number; minutes: number };
export type WebSnapshot = Snapshot & { reports?: Record<string, ProjectReport> };

const options = { cache: "no-store", credentials: "omit", redirect: "error" } as const;

// Keep Supabase Auth, Storage and Realtime on their native transports.
export function websiteFetch(projectUrl: string): typeof fetch {
  const rest = new URL("/rest/v1/", projectUrl).href;
  return async (input, init) => {
    const href = input instanceof Request ? input.url : String(input);
    if (!href.startsWith(rest)) return fetch(input, init);

    const request = new Request(input, init);
    const headers = new Headers(request.headers);
    headers.delete("apikey");
    return fetch("/api/v1/data/" + href.slice(rest.length), {
      ...options, headers, method: request.method, signal: request.signal,
      body: request.body ? await request.arrayBuffer() : undefined,
    });
  };
}

export function createWebCloudStore(db: SupabaseClient, workspace: Workspace, userId: string): CohivraStore {
  return {
    ...createCloudStore(db, workspace, userId),
    async load(): Promise<WebSnapshot> {
      const { data: { session }, error } = await db.auth.getSession();
      if (error || !session || session.user.id !== userId) throw new Error("Please sign in again.");
      const response = await fetch("/api/v1/workspaces/" + encodeURIComponent(workspace.id) + "/snapshot", {
        ...options, headers: { Authorization: "Bearer " + session.access_token, Accept: "application/json" },
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(data?.message || "Cannot load the workspace. Check the Cohivra API.");
      if (data.userId !== userId || data.workspace?.id !== workspace.id) throw new Error("Workspace or account changed. Please reload.");
      if (!Array.isArray(data.announcements)) return { ...data, announcements: [], announcementsUnavailable: true };
      return data;
    },
  };
}
