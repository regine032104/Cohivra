import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentGroup, documentProjects, folderDestination, projectDocuments, projectFolderTree, actionItems, actionRows, agendaBody, bodyText, checklist, createLocalStore, emptyWorkspace, heading, isoToZoned, LIVE_TRANSCRIPT_HEADING, LOCAL_KEY, meetingIcs, momBody, momState, newBody, para, parseBody, savePage, sharePage, syncActions, table, text, ticketForAi, toCsv, toHtml, toMarkdown, toRtf, zonedToIso, type Meeting, type RichNode, type Snapshot, type Task } from '../src/index';
import { documentResources } from '../src/resources';

test('the Files view can index embedded images and safe document links', () => {
  const link = (href: string, label: string) => text(label, [{ type: 'link', attrs: { href } }]);
  const body = newBody([
    { type: 'image', attrs: { src: 'data:image/png;base64,AAAA', alt: 'Whiteboard.png' } },
    { type: 'paragraph', content: [
      link('https://example.com/notes', 'Meeting notes'),
      link('https://example.com/notes', 'Repeated link'),
      link('javascript:alert(1)', 'Unsafe link'),
    ] },
  ]);
  assert.deepEqual(documentResources(body.doc), [
    { kind: 'image', name: 'Whiteboard.png', url: 'data:image/png;base64,AAAA' },
    { kind: 'link', name: 'Meeting notes', url: 'https://example.com/notes' },
  ]);
});

// A 1x1 PNG.
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const picture: RichNode = { type: 'image', attrs: { src: PIXEL, width: 50, notes: ['Move this button'] } };
const body = newBody([heading(1, 'Dashboard'), { type: 'paragraph', content: [text('Very ', [{ type: 'bold' }]), text('crowded <b>', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])] }, picture, table(['A', 'B'], [['1', '2|3']]), checklist([{ text: 'Do it', done: true }])]);

function store() {
  const saved = new Map<string, string>();
  const local = createLocalStore({
    storage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => void saved.set(k, v), removeItem: (k) => void saved.delete(k) },
    files: { save: async () => {}, url: async () => null, delete: async () => {} },
  });
  return { saved, local };
}

test('saved workspaces support nested folders without moving existing documents', async () => {
  const { saved, local } = store();
  const { document_folders: _, ...legacy } = emptyWorkspace();
  saved.set(LOCAL_KEY, JSON.stringify(legacy));
  const rootPage = await local.insert('pages', { title: 'Earlier document' });
  const parent = await local.insert('document_folders', { name: 'Research' });
  const child = await local.insert('document_folders', { parent_id: parent.id, name: 'Research' });
  const page = await local.insert('pages', { folder_id: child.id });
  const file = await local.insert('documents', { folder_id: child.id, name: 'Paper.txt', mime: 'text/plain', path: 'local/paper.txt' });
  await assert.rejects(local.insert('document_folders', { name: ' research ' }), /already exists/);
  await assert.rejects(local.update('pages', page.id, { folder_id: 'missing' }), /no longer exists/);

  const snapshot = await local.load();
  assert.equal(snapshot.document_folders.find((folder) => folder.id === child.id)?.parent_id, parent.id);
  assert.equal(snapshot.pages.find((item) => item.id === rootPage.id)?.folder_id ?? null, null);
  assert.equal(snapshot.pages.find((item) => item.id === page.id)?.folder_id, child.id);
  assert.equal(snapshot.documents.find((item) => item.id === file.id)?.folder_id, child.id);
});

test('documents export as text formats without unsafe links or markup', () => {
  const html = toHtml(body, 'T');
  assert.ok(html.includes('<strong>Very </strong>') && html.includes('crowded &#60;b&#62;') && !html.includes('javascript:'));
  assert.ok(html.includes(PIXEL) && html.includes('<li>Move this button</li>') && html.includes('<th><p>A</p></th>'));
  const md = toMarkdown(body.doc, () => 'shot.png');
  assert.ok(md.includes('# Dashboard') && md.includes('**Very** ') && md.includes('![Screenshot](shot.png)') && md.includes('1. Move this button') && md.includes('| 1 | 2\\|3 |') && md.includes('- [x] Do it'));
  assert.ok(bodyText(body).includes('A | B') && bodyText(body).includes('[x] Do it'));
  const rtf = toRtf({ ...body, footer: 'Café', pageNumbers: true });
  assert.ok(rtf.startsWith('{\\rtf1') && rtf.includes('\\pngblip\\picw1\\pich1') && rtf.includes('Caf\\u233?') && rtf.includes('\\chpgn'));
  assert.equal(toCsv([['=1+1', 'a"b']]), '﻿"\'=1+1","a""b"');
});

test('saving keeps earlier versions and deleting removes their contents', async () => {
  const { local, saved } = store();
  const page = await local.insert('pages', { title: 'P' });
  const first = newBody([para('one')]);
  await local.update('pages', page.id, await savePage(local, page, first));
  const patch = await savePage(local, { ...page, versions: [] }, newBody([para('one two')]), true);
  assert.equal(patch.words, 2);
  assert.equal(patch.versions?.length, 1);
  assert.equal(bodyText(parseBody(await local.readBody(patch.versions![0].id))), 'one');
  await local.update('pages', page.id, patch);
  await local.remove('pages', page.id);
  assert.equal([...saved.keys()].filter((k) => k.startsWith('cohivra.body.')).length, 0);
});

test('minutes are built only from what was recorded, and tasks are not duplicated', () => {
  const s: Snapshot = { ...emptyWorkspace(), members: [{ id: '1', workspace_id: 'local', user_id: 'u', role: 'owner', full_name: 'Alex Lee', email: '' }] };
  const meeting = { id: 'm', title: 'Sync', starts_at: '2026-12-05T06:00:00.000Z', duration_minutes: 30, location: '', agenda: '', minutes: '', decisions: '', status: 'scheduled', attendee_ids: ['u'] } as unknown as Meeting;
  const mom = momBody(s, meeting);
  assert.ok(bodyText(mom).includes('Alex Lee') && bodyText(mom).includes('Action items'));
  const linked = { title: 'Send slides', meeting_id: 'm', assignee_id: 'u', due_date: '2026-12-12', status: 'todo' } as Task;
  const draft = momBody({ ...s, tasks: [linked] }, meeting, { agenda: agendaBody(s, meeting).doc });
  assert.equal(bodyText(draft).split('30 minutes').length, 2);
  assert.equal(bodyText(draft).split('Send slides').length, 2);
  assert.deepEqual(actionItems(draft.doc, s.members), [{ title: 'Send slides', done: false, assignee: 'u', due: '2026-12-12' }]);
  const spoken = [heading(2, `${LIVE_TRANSCRIPT_HEADING}9:00 AM`), para('Review the checklist.')];
  const previous = newBody([para('Old draft.'), ...spoken, heading(2, 'Old section'), para('Old notes.')]).doc;
  const rebuilt = momBody(s, meeting, { previous });
  assert.deepEqual(rebuilt.doc.content, [...(mom.doc.content ?? []), ...spoken]);
  assert.deepEqual(actionItems(mom.doc, s.members), []);
  assert.equal(momState({ ...meeting, has_mom: true }), 'draft');
  assert.equal(momState({ ...meeting, has_mom: true, approved_at: 'now' }), 'done');
  const doc: RichNode = { type: 'doc', content: [heading(2, 'Action items'), checklist([{ text: 'Improve mobile layout @Alex Lee due 2026-12-12' }, { text: 'Send notes.', done: true }]), heading(2, 'Pending issues'), checklist([{ text: 'Not an action' }])] };
  const items = actionItems(doc, s.members);
  assert.deepEqual(items.map((i) => [i.title, i.assignee, i.due, i.done]), [['Improve mobile layout', 'u', '2026-12-12', false], ['Send notes.', null, null, true]]);
  const existing = [{ title: 'send notes', status: 'todo' }] as Task[];
  const plan = syncActions([...items, items[0]], existing);
  assert.equal(plan.create.length, 1);
  assert.equal(plan.finish.length, 1);
  assert.equal(actionRows(s, 'm').length, 1);
});

test('meeting times convert between time zones and export to calendars', () => {
  assert.equal(zonedToIso('2026-12-05T14:00', 'Asia/Manila'), '2026-12-05T06:00:00.000Z');
  assert.equal(zonedToIso('2026-07-01T09:00', 'America/New_York'), '2026-07-01T13:00:00.000Z');
  assert.equal(isoToZoned('2026-12-05T06:00:00.000Z', 'Asia/Manila'), '2026-12-05T14:00');
  const ics = meetingIcs(emptyWorkspace(), { id: 'm', title: 'A, B', starts_at: '2026-12-05T06:00:00.000Z', duration_minutes: 30, location: '', attendee_ids: [], reminder_minutes: 10 } as unknown as Meeting);
  assert.ok(ics.includes('DTSTART:20261205T060000Z') && ics.includes('DTEND:20261205T063000Z') && ics.includes('SUMMARY:A\\, B') && ics.includes('TRIGGER:-PT10M'));
});

test('a ticket for AI keeps screenshots beside their words, and shared pages include documents', async () => {
  const s = emptyWorkspace();
  const task = { id: 't', project_id: 'p', title: 'Fix dashboard', priority: 'high', status: 'todo', type: 'bug', assignee_id: null, due_date: null } as unknown as Task;
  const packet = ticketForAi(s, task, body);
  assert.equal(packet.pictures[0].name, 'screenshot-1.png');
  assert.ok(packet.markdown.includes('![Screenshot 1](screenshots/screenshot-1.png)') && packet.text.indexOf('crowded') < packet.text.indexOf('screenshot-1.png'));
  assert.ok(packet.html.includes(PIXEL) && packet.text.includes('Priority: High'));
  s.pages = [{ id: 'g', title: 'Doc', kind: 'doc', meeting_id: null, task_id: null } as never];
  const page = sharePage(s, { projects: [], meetings: [], pages: ['g'] }, new Date(), { g: body }).join('');
  assert.ok(page.includes('Dashboard') && page.includes('img-src data:') && !page.includes('<script'));
});

test('project folders keep new empty branches separate and share only relevant legacy paths', async () => {
  const { local } = store();
  const a = await local.insert('projects', { name: 'Alpha' });
  const b = await local.insert('projects', { name: 'Beta' });
  assert.deepEqual(documentProjects(await local.load()).projects.map(p => p.id), [a.id, b.id]);
  assert.deepEqual((await local.load()).document_folders, []);
  const shared = await local.insert('document_folders', { name: 'Old uploads' });
  const inner = await local.insert('document_folders', { name: 'Plans', parent_id: shared.id });
  const meeting = await local.insert('meetings', { title: 'Planning', project_id: a.id });
  const task = await local.insert('tasks', { title: 'Launch', project_id: b.id });
  const page = await local.insert('pages', { title: 'Agenda', project_id: b.id, meeting_id: meeting.id, folder_id: inner.id });
  const file = await local.insert('documents', { name: 'Launch.txt', project_id: a.id, task_id: task.id, folder_id: shared.id });
  await local.insert('pages', { title: 'Unassigned', project_id: null });
  const before = await local.load();
  const alpha = projectDocuments(before, a.id);
  const beta = projectDocuments(before, b.id);
  assert.deepEqual(alpha.pages.map(p => p.id), [page.id]);
  assert.deepEqual(alpha.documents, []);
  assert.deepEqual(beta.pages, []);
  assert.deepEqual(beta.documents.map(f => f.id), [file.id]);

  const root = await folderDestination(local, before, a.id, null);
  const empty = await local.insert('document_folders', { name: 'Design', parent_id: root });
  const nested = await folderDestination(local, await local.load(), a.id, shared.id);
  const drafts = await local.insert('document_folders', { name: 'Drafts', parent_id: nested });
  const data = await local.load();
  assert.equal(await folderDestination(local, data, a.id, null), root);
  assert.equal(await folderDestination(local, data, a.id, empty.id), empty.id);
  assert.deepEqual(projectFolderTree(data, a.id, alpha.pages).folders.map(f => [f.id, f.parent_id]),
    [[shared.id, null], [inner.id, shared.id], [empty.id, null], [drafts.id, shared.id]]);
  assert.deepEqual(projectFolderTree(data, b.id, beta.documents).folders.map(f => f.id), [shared.id]);
  await assert.rejects(folderDestination(local, data, b.id, empty.id), /no longer available/);
});

test('the simplified document filter groups templates and linked notes by their work', () => {
  const plain = { meeting_id: null, task_id: null };
  for (const kind of ['doc', 'note', 'report', 'project', 'proposal'] as const) {
    assert.equal(documentGroup({ ...plain, kind }), 'project');
  }
  for (const kind of ['agenda', 'meeting_notes', 'mom'] as const) {
    assert.equal(documentGroup({ ...plain, kind }), 'meeting');
  }
  assert.equal(documentGroup({ ...plain, kind: 'task' }), 'task');
  assert.equal(documentGroup({ ...plain, kind: 'doc', task_id: 't1' }), 'task');
  assert.equal(documentGroup({ ...plain, kind: 'note', meeting_id: 'm1' }), 'meeting');
});
