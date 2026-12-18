import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Workspace } from "@cohivra/shared";
import { createWebCloudStore, websiteFetch } from "../src/lib/backend";

const origin = "https://fixture.test";
const workspace = { id: "00000000-0000-4000-8000-000000000001", name: "Fixture" } as Workspace;
function client() {
  return createClient(origin, "sb_publishable_fixture", {
    global: { fetch: websiteFetch(origin) },
    accessToken: async () => "fixture",
  });
}

test("website sends database writes through Laravel with the current user's token and exact document text", async (t) => {
  const requests: Request[] = [];
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    requests.push(new Request(new URL(input, "https://cohivra.test"), init));
    return Response.json({ id: "t" });
  });
  const db = client();
  const { error } = await db.from("tasks").insert({ title: "Review" }).select().single();
  assert.equal(error, null);
  const request = requests[0]!;
  assert.equal(request.url, "https://cohivra.test/api/v1/data/tasks?select=*");
  assert.equal(request.headers.get("Authorization"), "Bearer fixture");
  assert.equal(request.headers.has("apikey"), false);
  assert.equal(request.headers.get("Accept"), "application/vnd.pgrst.object+json");
  assert.deepEqual(await request.json(), { title: "Review" });
  const body = "  Notes\nrésumé ✓  ";
  await createWebCloudStore(db, workspace, "user").writeBody("doc", body);
  assert.equal((await requests[1]!.json()).body, body);
  assert.match(requests[1]!.headers.get("Prefer")!, /resolution=merge-duplicates/);
  await db.rpc("my_invites");
  assert.equal(requests[2]?.url, "https://cohivra.test/api/v1/data/rpc/my_invites");
});

test("auth, storage and other origins stay on their original URLs", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => new Response(url));
  for (const url of [origin + "/auth/v1/user", origin + "/storage/v1/object/docs", "https://other.test/rest/v1/tasks"]) {
    assert.equal(await (await websiteFetch(origin)(url)).text(), url);
  }
});

test("workspace reads reject a response for a different viewer or workspace", async (t) => {
  const db = createClient(origin, "sb_publishable_fixture", { auth: { persistSession: false } });
  t.mock.method(db.auth, "getSession", async () => ({ data: { session: { user: { id: "user" }, access_token: "fixture" } } }));
  const store = createWebCloudStore(db, workspace, "user");
  const data = { userId: "user", workspace: { ...workspace }, reports: {} };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/v1/workspaces/" + workspace.id + "/snapshot");
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer fixture");
    return Response.json(data);
  });
  assert.deepEqual(await store.load(), data);
  data.userId = "other";
  await assert.rejects(store.load(), /account changed/);
  data.userId = "user";
  data.workspace.id = "other";
  await assert.rejects(store.load(), /account changed/);
});
