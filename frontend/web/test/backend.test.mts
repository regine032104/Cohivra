import { websiteConfig } from "../hosting";
import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { createCloudStore, workspaceChat, type ChatMessage, type Workspace } from "@cohivra/shared";
import { createWebCloudStore, websiteFetch } from "../src/lib/backend";

test("deployment requires a trusted HTTPS origin and routes the API before the SPA", () => {
  for (const origin of [undefined, "http://dev.internal", "https://127.0.0.1",
    "https://api.example.com", "https://user:pass@api.company.org", "https://api.company.org/path"]) {
    assert.throws(() => websiteConfig(origin));
  }
  assert.deepEqual(websiteConfig("https://api.company.org/").rewrites.map(r => r.destination),
    ["https://api.company.org/api/v1/:path*", "/index.html"]);
});

const origin = "https://fixture.test";
test("direct Supabase hosting is explicit and cannot also proxy Laravel", () => {
  assert.throws(() => websiteConfig("https://api.company.org", true));
  const routes = websiteConfig(undefined, true);
  assert.deepEqual(routes.rewrites.map(r => r.destination), ["/index.html"]);
  assert(routes.headers[0]!.headers.some(h => h.key === "X-Frame-Options"));
});
const workspace = { id: "00000000-0000-4000-8000-000000000001", name: "Fixture" } as Workspace;
function client() {
  return createClient(origin, "sb_publishable_fixture", {
    global: { fetch: websiteFetch(origin) },
    accessToken: async () => "fixture",
  });
}

test("native Supabase and website chat share workspace history in both directions", async t => {
  const messages: ChatMessage[] = [];
  const paths = new Set<string>();
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input, "https://cohivra.test");
    paths.add(url.pathname);
    const request = new Request(url, init);
    if (request.method === "POST") {
      const row = await request.json();
      assert.deepEqual(Object.keys(row).sort(), ["body", "workspace_id"]);
      const author_id = request.headers.get("Authorization")!.split(" ")[1];
      messages.unshift({ ...row, id: String(messages.length), author_id, created_at: new Date().toISOString() });
      return new Response(null, { status: 201 });
    }
    assert.equal(url.searchParams.get("order"), "created_at.desc,id.desc");
    assert.equal(url.searchParams.get("limit"), "100");
    return Response.json(messages.filter(row => "eq." + row.workspace_id === url.searchParams.get("workspace_id")));
  });
  const native = createClient(origin, "sb_publishable_fixture", { accessToken: async () => "mobile" });
  const phone = workspaceChat(native, workspace.id);
  const web = workspaceChat(client(), workspace.id);
  await web.send("Web to phone");
  assert.equal((await phone.history())[0].body, "Web to phone");
  await phone.send("  Phone to web 👍  ");
  assert.deepEqual((await web.history()).map(m => [m.author_id, m.body]), [
    ["fixture", "Web to phone"], ["mobile", "Phone to web 👍"],
  ]);
  assert.deepEqual(await workspaceChat(native, "other").history(), []);
  assert.deepEqual(paths, new Set(["/rest/v1/workspace_messages", "/api/v1/data/workspace_messages"]));
  await assert.rejects(phone.send("   "));
  await assert.rejects(phone.send("x".repeat(2001)));
  assert.equal(messages.length, 2);
});

test("chat refreshes on subscription, reconnection and scoped inserts, then unsubscribes", t => {
  const db = client();
  const channel = db.channel("test");
  let insert!: () => void;
  let connected!: (status: string) => void;
  t.mock.method(db, "channel", () => channel);
  t.mock.method(channel, "on", (type: string, filter: object, handler: () => void) => {
    assert.equal(type, "postgres_changes");
    assert.deepEqual(filter, { event:"INSERT", schema:"public", table:"workspace_messages", filter:"workspace_id=eq." + workspace.id });
    insert = handler;
    return channel;
  });
  t.mock.method(channel, "subscribe", (handler: typeof connected) => { connected = handler; return channel; });
  const remove = t.mock.method(db, "removeChannel", async () => "ok");
  let calls = 0;
  const stop = workspaceChat(db, workspace.id).subscribe(() => calls++);
  connected("SUBSCRIBED");
  insert();
  connected("CHANNEL_ERROR");
  connected("SUBSCRIBED");
  assert.equal(calls, 3);
  stop();
  assert.equal(remove.mock.calls[0].arguments[0], channel);
});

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

test("web and mobile reject a stale task edit without retrying the write", async (t) => {
  const requests: URL[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const target = new URL(url, "https://cohivra.test");
    assert.equal(init.method, "PATCH");
    requests.push(target);
    return Response.json(requests.length === 1 ? [{ id: "task" }] : []);
  });
  const native = createClient(origin, "sb_publishable_fixture", { accessToken: async () => "fixture" });
  await createCloudStore(native, workspace, "member").update("tasks", "task", {status:"in_review"}, 3);
  await assert.rejects(createWebCloudStore(client(), workspace, "manager").update("tasks", "task", {status:"done"}, 3), /Review the latest version/);
  assert.deepEqual(requests.map(url => url.pathname), ["/rest/v1/tasks", "/api/v1/data/tasks"]);
  for (const url of requests) assert.equal(url.searchParams.get("edit_version"), "eq.3");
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
  assert.deepEqual(await store.load(), { ...data, announcements: [], announcementsUnavailable: true });
  Object.assign(data, { announcements: [{ title: "Team update", body: "Ready" }] });
  assert.deepEqual(await store.load(), data);
  data.userId = "other";
  await assert.rejects(store.load(), /account changed/);
  data.userId = "user";
  data.workspace.id = "other";
  await assert.rejects(store.load(), /account changed/);
});
