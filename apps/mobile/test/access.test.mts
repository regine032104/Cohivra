import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { isTicket, seed, ticketSummaryText } from '@cohivra/shared';
import { finishGoogleLogin, googleLogin, mobileCallback, verifiedGmail } from '../src/lib/googleLogin';
import { personalDocuments } from '../src/lib/personalDocuments';
import { visibleTickets } from '../src/lib/tickets';

test('a resolved urgent ticket stays searchable without raising the open urgent count', () => {
  const data = seed();
  const item = data.tasks[0]!;
  data.tasks = ['2026-09-01', '2026-12-01'].map((completed_at, i) => ({
    ...item, id:String(i), title:'QA regression', type:'bug', priority:'urgent', status:'done', completed_at,
  }));
  const filter = {project:item.project_id, query:'regression', status:'', priority:''};
  const result = visibleTickets(data, filter);
  assert.deepEqual(result.map(t=>t.id), ['1','0']);
  assert.equal(ticketSummaryText(result), '2 tickets · 0 open · 0 open urgent');
  data.tasks[0]!.status='in_progress';
  assert.equal(ticketSummaryText(visibleTickets(data, {...filter,status:'open'})), '1 ticket · 1 open · 1 open urgent');
});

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

test('Documents lists my standalone work, uploads and their folder paths in the selected project', () => {
  const data = seed();
  const project = data.projects[0].id;
  const page = {
    ...data.pages[0], project_id: project, created_by: data.userId, id: 'mine', kind: 'doc' as const,
    meeting_id: null, task_id: null, folder_id: 'child',
  };
  data.pages = [
    page,
    { ...page, id: 'other-user', created_by: 'someone-else' },
    { ...page, id: 'other-project', project_id: 'another' },
    { ...page, id: 'meeting', kind: 'mom' },
    { ...page, id: 'task', task_id: 'linked-task' },
  ];
  const file = { ...data.documents[0], id: 'upload', project_id: project, task_id:null, meeting_id:null, uploaded_by:data.userId };
  data.documents = [file, { ...file, id:'shared', uploaded_by:'someone-else' }];
  const folder = (id:string, parent_id:string|null, name=id) =>
    ({id, parent_id, name, workspace_id:data.workspace.id, created_at:page.created_at});
  data.document_folders = [
    folder('scope',null,'.cohivra-project-'+project),
    folder('parent','scope'), folder('child','parent'), folder('empty','scope'), folder('other','scope'),
  ];
  const result = personalDocuments(data,project,['empty']);
  assert.deepEqual(result.pages.map(p=>p.id), ['mine']);
  assert.deepEqual(result.documents.map(f=>f.id), ['upload']);
  assert.deepEqual(result.tree.map(f=>f.id), ['parent','child','empty']);
  assert.equal(result.tree[0]?.parent_id,null);
});
