import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeProjectWork, ticketSummary, workSummary, ACCENTS, addSampleData, archivedProjects, BOARD_GROUPS, createLocalStore, dashboard, doesTask, emptyWorkspace, filterTasks, formatDuration, meetingGroups, minutesOfMeeting, momState, PAGE_KINDS, palette, positionFor, projectKey, removeSampleData, safeFileName, seed, sharePage, themeColors, type AccentName } from '../src/index';

test('only the person doing a task writes its work; with nobody assigned anyone can', () => {
  const task = (assignee_id: string | null) => ({ assignee_id }) as Parameters<typeof doesTask>[0];
  assert.equal(doesTask(task(null), 'me'), true);
  assert.equal(doesTask(task('me'), 'me'), true);
  assert.equal(doesTask(task('john'), 'me'), false);
});

test('card positions land between neighbours', () => {
  const column = seed().tasks.slice(0, 3);
  assert.equal(positionFor(column, 'x', 't-2'), 1.5);
  assert.equal(positionFor(column, 'x', 't-1'), 0.5);
  assert.equal(positionFor(column, 'x'), 4);
});

test('project keys are valid and unique', () => {
  for (const name of ['Field study', '2024 plan', 'é', '']) assert.match(projectKey(name, []), /^[A-Z][A-Z0-9]{1,9}$/);
  assert.equal(projectKey('Field study', ['FIELD']), 'FIELD2');
});

function memory() {
  const saved = new Map<string, string>();
  const files = new Map<string, unknown>();
  return {
    saved, files,
    options: {
      storage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) },
      files: { save: async (p: string, d: unknown) => void files.set(p, d), url: async (p: string) => (files.has(p) ? p : null), delete: async (p: string) => void files.delete(p) },
    },
  };
}

test('the personal store starts empty, numbers tasks and persists', async () => {
  const { options } = memory();
  assert.deepEqual((await createLocalStore(options).load()).projects, []);
  const store = createLocalStore(options);
  const project = await store.insert('projects', { name: 'Home', key: 'HOME' });
  const [first, second] = await Promise.all([store.insert('tasks', { project_id: project.id, title: 'A' }), store.insert('tasks', { project_id: project.id, title: 'B' })]);
  assert.deepEqual([first.number, second.number], [1, 2]);
  await store.update('tasks', first.id, { status: 'done' });
  assert.equal((await createLocalStore(options).load()).tasks.find((t) => t.id === first.id)?.status, 'done');
});

test('moving a ticket assigns a destination number and keeps its details, files and comments', async () => {
  const { options } = memory();
  const store = createLocalStore(options);
  const from = await store.insert('projects', { name: 'General', key: 'GEN' });
  const to = await store.insert('projects', { name: 'Tanaw', key: 'TAN' });
  const sprint = await store.insert('sprints', { project_id: from.id, name: 'QA' });
  const ticket = await store.insert('tasks', { project_id: from.id, sprint_id: sprint.id, title: 'QA UI/UX' });
  await store.insert('tasks', { project_id: to.id, title: 'Existing ticket', position: 10 });
  const page = await store.insert('pages', { project_id: from.id, task_id: ticket.id, kind: 'ticket' });
  await store.writeBody(page.id, 'QA steps');
  await store.insert('documents', { project_id: from.id, task_id: ticket.id, name: 'Screenshot.png' });
  await store.insert('comments', { task_id: ticket.id, body: 'Ready to review' });

  await assert.rejects(store.update('tasks', ticket.id, { project_id: 'missing' }), /project no longer exists/);
  await store.update('tasks', ticket.id, { project_id: to.id });
  const lateUpload = await store.insert('documents', { project_id: from.id, task_id: ticket.id, name: 'Late upload.png' });
  const state = await store.load();
  assert.deepEqual(state.tasks.find((t) => t.id === ticket.id), { ...ticket, project_id: to.id, sprint_id: null, number: 2, position: 11 });
  assert.equal(state.pages[0].project_id, to.id);
  assert.equal(await store.readBody(page.id), 'QA steps');
  assert.deepEqual(state.documents.map((d) => d.project_id), [to.id, to.id]);
  assert.equal(lateUpload.project_id, to.id);
  assert.equal(state.comments[0].task_id, ticket.id);
  assert.equal((await store.insert('tasks', { project_id: from.id, title: 'Another ticket' })).number, 2);
});

test('the personal store rejects duplicate project names on creation and rename', async () => {
  const { options } = memory();
  const store = createLocalStore(options);
  const existing = store.insert('projects', { name: 'Field Study', key: 'FIELD' });
  const duplicate = store.insert('projects', { name: '  field STUDY  ', key: 'FIELD2' });
  const [original] = await Promise.all([existing, assert.rejects(duplicate, /project with that name already exists/)]);
  const other = await store.insert('projects', { name: 'Planning', key: 'PLAN' });
  await assert.rejects(store.update('projects', other.id, { name: 'FIELD STUDY' }), /project with that name already exists/);
  await store.update('projects', original.id, { name: 'Field study' });
  assert.deepEqual((await store.load()).projects.map(({ name }) => name), ['Field study', 'Planning']);
});

test('removing a meeting removes its recording files, and long text is kept whole', async () => {
  const { options, files } = memory();
  const store = createLocalStore(options);
  const long = 'word '.repeat(200_000);
  const meeting = await store.insert('meetings', { title: 'Long', minutes: long });
  const path = await store.upload('recordings', 'a.m4a', new ArrayBuffer(1), 'audio/mp4');
  await store.insert('recordings', { meeting_id: meeting.id, path });
  assert.equal((await store.load()).meetings[0].minutes.length, long.length);
  assert.equal(files.size, 1);
  await store.remove('meetings', meeting.id);
  assert.equal(files.size, 0);
  assert.equal((await store.load()).recordings.length, 0);
});

test('unreadable saved data is reported, not replaced', async () => {
  const { options, saved } = memory();
  saved.set('cohivra.local.v1', '{oops');
  await assert.rejects(createLocalStore(options).load(), /could not be read/);
});

test('dashboard and minutes reflect the data', () => {
  const s = seed();
  assert.equal(dashboard(s).overdue, 1);
  assert.equal(dashboard(s).upcoming.length, 1);
  assert.match(minutesOfMeeting(s, 'mt-2'), /Run a pilot before recruiting/);
});

test('file names cannot include path traversal', () => {
  assert.equal(safeFileName('../../etc/passwd'), 'etc-passwd');
});

test('minutes status follows what was written and whether the meeting was held', () => {
  assert.equal(momState({ minutes: ' ', decisions: '', status: 'held' }), 'missing');
  assert.equal(momState({ minutes: 'Talked', decisions: '', status: 'scheduled' }), 'draft');
  assert.equal(momState({ minutes: '', decisions: 'Go', status: 'held' }), 'done');
});

test('meetings group into upcoming, past and cancelled', () => {
  const [upcoming, past, cancelled] = meetingGroups(seed().meetings);
  assert.deepEqual([upcoming.meetings.map((m) => m.id), past.meetings.map((m) => m.id), cancelled.meetings.length], [['mt-1'], ['mt-2'], 0]);
});

test('project groups cover every status once', () => {
  assert.deepEqual(BOARD_GROUPS.flatMap((g) => g.statuses).sort(), ['backlog', 'done', 'in_progress', 'in_review', 'todo']);
});

test('task filters combine', () => {
  const s = seed();
  assert.deepEqual(filterTasks(s.tasks, { due: 'overdue' }).map((t) => t.number), [3]);
  assert.deepEqual(filterTasks(s.tasks, { status: 'open', priority: 'urgent' }).map((t) => t.number), [5]);
  assert.deepEqual(filterTasks(s.tasks, { query: 'consent', status: 'open' }), []);
  assert.equal(filterTasks(s.tasks, {}).length, s.tasks.length);
});

test('long durations and file names read well', () => {
  assert.equal(formatDuration(3 * 3600 + 5), '3:00:05');
});

test('the shared copy shows only what was chosen and cannot run scripts', () => {
  const s = seed();
  s.library_references.push({
      id: 'r-1', workspace_id: s.workspace.id, project_id: 'p-1', type: 'article', title: 'A mathematical theory of communication', authors: ['Shannon, Claude E.'],
      year: 1948, venue: 'Bell System Technical Journal', volume: '27', issue: '3', pages: '379-423', doi: '10.1002/j.1538-7305.1948.tb01338.x', url: '',
      abstract: '', tags: ['theory'], notes: '', is_read: true, added_by: 'you', created_at: s.projects[0].created_at,
    });
  s.projects[0].name = '<script>alert(1)</script>';
  const html = sharePage(s, { projects: ['p-1'], meetings: [] }).join('');
  assert.ok(!html.includes('<script'));
  assert.ok(html.includes('&#60;script'));
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(!html.includes('Minutes of meeting') && !html.includes('Shannon'));
});

test('every color theme keeps text readable', () => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const ratio = (x: string, y: string) => { const [hi, lo] = [light(x), light(y)].sort((p, q) => q - p); return (hi! + 0.05) / (lo! + 0.05); };
  for (const scheme of Object.keys(palette) as (keyof typeof palette)[]) for (const name of Object.keys(ACCENTS) as AccentName[]) {
    const c = themeColors(scheme, name);
    for (const [fg, bg] of [[c.accentInk, c.accent], [c.accent, c.surface], [c.accent, c.canvas], [c.accent, c.accentSoft], [c.ink, c.canvas], [c.muted, c.sunken]]) {
      assert.ok(ratio(fg!, bg!) >= 4.5, `${scheme} ${name} ${fg} on ${bg}: ${ratio(fg!, bg!).toFixed(2)}`);
    }
  }
});

test('an empty personal workspace has one owner', () => {
  assert.equal(emptyWorkspace().members[0].role, 'owner');
  assert.equal(dashboard(emptyWorkspace()).open, 0);
});

test('minutes and shares exclude archived recording data', () => {
  const data = seed();
  data.recordings.push({ id: 'rec', workspace_id: 'demo-ws', meeting_id: 'mt-2', path: 'x', mime: 'audio/webm', duration_seconds: 65, size_bytes: 1, created_by: 'you', created_at: data.meetings[1].created_at });
  assert.doesNotMatch(minutesOfMeeting(data, 'mt-2'), /recording/i);
  assert.doesNotMatch(sharePage(data, { projects: [], meetings: ['mt-2'] }).join(''), /<audio|Recordings/i);
});

test('sample data fills every kind of document, links work to its people, and it can be taken out again', async () => {
  const { options, saved, files } = memory();
  const store = createLocalStore(options);
  const made = await addSampleData(store);
  const s = await store.load();
  assert.equal(s.projects.length, 2);
  assert.ok(s.members.length >= 5);
  const kinds = new Set(s.pages.map((p) => p.kind));
  for (const kind of PAGE_KINDS) assert.ok(kinds.has(kind.id), `no ${kind.id} document`);
  // Every document has text, and every task document points at a real task.
  for (const page of s.pages) {
    assert.ok(saved.get(`cohivra.body.${page.id}`), `${page.title} has no body`);
    if (page.task_id) assert.ok(s.tasks.some((t) => t.id === page.task_id));
    if (page.meeting_id) assert.ok(s.meetings.some((m) => m.id === page.meeting_id));
  }
  assert.ok(s.tasks.some((t) => t.type === 'bug') && s.tasks.some((t) => t.meeting_id), 'tickets and meeting action items');
  assert.deepEqual([...new Set(s.meetings.map((m) => m.status))].sort(), ['cancelled', 'held', 'scheduled']);
  assert.ok(s.meetings.some((m) => m.approved_at) && s.meetings.some((m) => m.has_mom && !m.approved_at));
  assert.equal(s.recordings.length, 0);
  assert.equal(s.library_references.length, 0);
  assert.ok(s.documents.length >= 4 && s.sprints.length === 3);
  // A document someone else is writing carries comments on highlighted words.
  const commented = s.pages.filter((p) => saved.get(`cohivra.body.${p.id}`)?.includes('"comments"'));
  assert.ok(commented.length >= 2);
  await assert.rejects(addSampleData(store), /already here/);

  await removeSampleData(store, made);
  const after = await store.load();
  for (const table of ['projects', 'sprints', 'tasks', 'comments', 'meetings', 'recordings', 'documents', 'library_references', 'pages'] as const) assert.equal(after[table].length, 0, table);
  assert.equal(files.size, 0);
  assert.deepEqual([...saved.keys()].filter((k) => k.startsWith('cohivra.body.')), []);
});

test('completion never archives a project and restoring it brings back its work once', () => {
  const data = seed();
  const project = data.projects[0]!;
  data.tasks = data.tasks.filter(t => t.project_id === project.id);
  assert.ok(data.tasks.length);
  data.tasks.forEach(task => { task.status = 'done'; });
  assert.equal(archivedProjects(data).has(project.id), false);
  data.tasks[0]!.status = 'todo';
  project.archived_at = new Date().toISOString();
  assert.equal(activeProjectWork(data).tasks.length, 0);
  project.archived_at = null;
  assert.deepEqual(activeProjectWork(data).tasks, data.tasks);
});

test('open urgent counts, blockers and retests agree after reopening', async () => {
  const store = createLocalStore(memory().options);
  const project = await store.insert('projects', { name: 'Release', key: 'REL' });
  const delivery = await store.insert('tasks', {project_id:project.id, title:'Ship', status:'done'});
  const issue = await store.insert('tasks', {project_id:project.id, title:'Crash', type:'bug', priority:'urgent', blocked_reason:'Need build'});
  const progress = workSummary([delivery,issue]);
  assert.equal(workSummary([]).label, 'No tasks or tickets yet');
  assert.equal(workSummary([{...issue, status:'done'}]).label,'1/1 QA resolved');
  assert.equal(progress.label,'1/1 tasks complete · 1 open QA');
  assert.deepEqual(progress.blocked,[issue]);
  await assert.rejects(store.update('tasks', issue.id, {status:'done'}), /retest/);
  for (const status of ['done','in_progress','done'] as const) {
    await store.update('tasks',issue.id,{status, retested_at: status === 'done' ? new Date().toISOString() : null});
    const data = await store.load();
    const current = data.tasks.find(t=>t.id===issue.id)!;
    assert.equal(ticketSummary([current]).urgent, status === 'done' ? 0 : 1);
    assert.equal(current.retested_by,status === 'done' ? data.userId : null);
    assert.equal(current.blocked_reason,null);
  }
});
