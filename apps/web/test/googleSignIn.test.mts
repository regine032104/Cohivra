import assert from "node:assert/strict";
import test from "node:test";
import { googleSignInStatus } from "../src/lib/googleSignIn";

const url = "https://example.supabase.co";
test("Google sign-in starts only for an enabled provider", async () => {
  for (const google of [true, false]) {
    const status = await googleSignInStatus(url, "test-key", async (input, init) => {
      assert.equal(String(input), url + "/auth/v1/settings");
      assert.equal(new Headers(init?.headers).get("apikey"), "test-key");
      assert.equal(init?.cache, "no-store");
      return Response.json({ external: { google } });
    });
    assert.equal(status, google ? "ready" : "disabled");
  }
});

test("failed or incomplete provider checks keep the workspace local", async () => {
  for (const request of [
    async () => { throw new Error("offline"); },
    async () => new Response(null, { status: 401 }),
    async () => Response.json({ external: {} }),
    async () => new Response("invalid"),
  ]) {
    assert.equal(await googleSignInStatus(url, "test-key", request), "unavailable");
  }
});
