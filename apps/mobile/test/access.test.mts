import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { isTicket, seed } from '@cohivra/shared';
import { finishGoogleLogin, googleLogin, mobileCallback, verifiedGmail } from '../src/lib/googleLogin';
import { visibleTickets } from '../src/lib/tickets';

test('Google browser login uses S256 and exchanges the matching code with Supabase', async () => {
  let challenge = '';
  let exchanges = 0;
  const db = createClient('https://example.supabase.co', 'test-key', {
    auth: { flowType: 'pkce', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, init) => {
      assert.match(String(url), /auth\/v1\/token\?grant_type=pkce/);
      const body = JSON.parse(String(init?.body));
      assert.equal(body.auth_code, 'test-code');
      assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'), challenge);
      exchanges++;
      return Response.json({
        access_token: 'fixture', refresh_token: 'fixture', expires_in: 3600, token_type: 'bearer',
        user: { id: 'user', email: 'example@gmail.com', email_confirmed_at: new Date().toISOString() },
      });
    } },
  });
  await googleLogin(db.auth, async (url, redirect) => {
    const params = new URL(url).searchParams;
    assert.equal(redirect, 'cohivra://auth/callback');
    assert.equal(params.get('provider'), 'google');
    assert.equal(params.get('redirect_to'), redirect);
    assert.equal(params.get('code_challenge_method')?.toLowerCase(), 's256');
    challenge = params.get('code_challenge')!;
    return { type: 'success', url: redirect + '?code=test-code' };
  });
  assert.equal(exchanges, 1);
  const { data: { session } } = await db.auth.getSession();
  assert.ok(session && verifiedGmail(session.user));
  assert.equal(verifiedGmail({ ...session.user, email: 'test@example.com' }), false);
});

test('cancelled, failed and unrelated links do not sign in', async () => {
  const db = createClient('https://example.supabase.co', 'test-key', {
    auth: { flowType: 'pkce', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async () => { throw new Error('Unexpected exchange'); } },
  });
  await googleLogin(db.auth, async () => ({ type: 'cancel' }));
  await assert.rejects(finishGoogleLogin(db.auth, mobileCallback + '-other?code=abc'), /Unexpected/);
  await assert.rejects(finishGoogleLogin(db.auth, mobileCallback + '?error=access_denied'), /not completed/);
  assert.equal((await db.auth.getSession()).data.session, null);
});

test('TANAW shows all 25 completed QA tickets and excludes other projects and regular tasks', () => {
  const data = seed();
  const bug = data.tasks.find(isTicket)!;
  data.tasks = Array.from({ length: 25 }, (_, i) => ({
    ...bug, project_id: 'tanaw', id: String(i), status: 'done' as const, description: 'Feedback ' + i,
  }));
  data.tasks.push(bug, { ...bug, id: 'task', project_id: 'tanaw', type: 'task' });
  const all = { project: 'tanaw', status: '', priority: '', query: '' };
  assert.equal(visibleTickets(data, all).length, 25);
  assert.equal(visibleTickets(data, { ...all, status: 'open' }).length, 0);
  assert.equal(visibleTickets(data, { ...all, status: 'done' }).length, 25);
  assert.equal(visibleTickets(data, { ...all, project: '' }).length, 26);
  assert.equal(visibleTickets(data, { ...all, query: 'feedback 24' })[0]?.id, '24');
});
