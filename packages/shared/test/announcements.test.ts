import assert from 'node:assert/strict';
import { test } from 'node:test';
import { announcementAlerts, categories, createLocalStore, emptyWorkspace, filterPosts, meetingPost, postState, receipt, recentAnnouncements, validateCategory, type Snapshot } from '../src/index';

test('each category asks for the relevant fields before publication', () => {
  const event = '2027-05-20T09:30:00Z';
  for (const category of categories) {
    assert.equal(!!validateCategory({ category }), category !== 'General announcement', category);
    assert.equal(validateCategory({ category, detail: 'Web', project: 'p', event, end: '2027-05-20T11:00:00Z', location: 'Room A' }), undefined);
  }
  assert.match(validateCategory({ category: 'Deadline reminder', detail: 'Draft' })!, /Due date/);
  assert.match(validateCategory({ category: 'Maintenance', detail: 'Portal', event, end: event })!, /after/);
  assert.match(validateCategory({ category: 'Meeting schedule', event })!, /location/);
  assert.match(validateCategory({ category: 'Deployment update', detail: 'QA', event })!, /project/);
  assert.match(validateCategory({ category: 'Urgent notice', detail: ' ' })!, /Action required/);
});

test('automatic meeting posts reference the meeting without a second alert or calendar entry', async () => {
  const store = fixture(emptyWorkspace());
  const meeting = await store.insert('meetings', {title:'Planning', starts_at:'2027-01-03T11:00:00Z', duration_minutes:30, attendee_ids:['ben']});
  const post = await store.insert('announcements', meetingPost(meeting));
  assert.equal(post.options?.meetingId, meeting.id);
  assert.equal(post.options?.event, undefined);
  assert.equal(validateCategory(post.options!), undefined);
  const data = await store.load();
  data.userId = 'ben';
  assert.equal(recentAnnouncements(data).length, 1);
  assert.equal(announcementAlerts(data).length, 0);
});

function fixture(data: Snapshot) {
  let saved = JSON.stringify(data);
  return createLocalStore({
    storage: { getItem: () => saved, setItem: (_, value) => { saved = value; }, removeItem() {} },
    files: { async save() {}, async url() { return null; }, async delete() {} },
  });
}

test('scheduled, pinned, expired and targeted posts stay in the right feeds', async () => {
  const store = fixture(emptyWorkspace());
  const t = '2027-01-02T12:00:00.000Z';
  const post = await store.insert('announcements', { title: 'Client call',body: 'Bring reports',publish_at:t,
    expires_at:'2027-01-02T14:00:00.000Z', options:{ project:'p', pinned:true, priority:'Important', category:'Meeting schedule', audience:'members', recipients:['ben'] } });
  const data = await store.load();
  const before = Date.parse(t)-60000;
  const during = Date.parse(t)+60000;
  assert.equal(postState(post,before),'Scheduled');
  assert.equal(postState(post,during+7200000),'Archived');
  assert.equal(recentAnnouncements(data,before).length,0);
  data.userId = 'eve';
  assert.equal(announcementAlerts(data,during).length,0);
  data.userId = 'ben';
  assert.equal(announcementAlerts(data,during).length,1);
  const board = {...data,local:true,manager:false,canEdit:false,name:'Lab',projects:[],members:[]};
  const filter = {tab:'Feed',search:'REPORTS',project:'p',priority:'Important',category:'Meeting schedule',date:''};
  assert.equal(filterPosts(board,filter,during).length,1);
  assert.equal(filterPosts(board,{...filter,priority:'Urgent'},during).length,0);
  assert.equal(filterPosts(board,{...filter,date:'2027-02-01'},during).length,0);
  assert.equal(filterPosts(board,{...filter,project:'other'},during).length,0);
  assert.equal(filterPosts(board,{...filter,category:'Maintenance'},during).length,0);
});

test('read, acknowledgment, reminders and edit history are revision-specific', async () => {
  const store = fixture(emptyWorkspace());
  const post = await store.insert('announcements',{title:'News',body:'Ready',options:{ack:true,comments:false}});
  const event = {announcement_id:post.id, revision:1};
  await store.insert('announcement_events',{...event,kind:'remind'});
  const data = await store.load();
  data.userId='ben';
  const reader = fixture(data);
  await reader.insert('announcement_events',{...event,kind:'read'});
  assert.equal(announcementAlerts(await reader.load())[0].title,'Acknowledgment requested');
  await reader.insert('announcement_events',{...event,kind:'ack'});
  assert.equal(announcementAlerts(await reader.load()).length,0);
  await assert.rejects(reader.insert('announcement_events',{...event,kind:'comment',body:'Hi'}));
  await store.update('announcements',post.id,{body:'Updated'});
  const next = await store.load();
  assert.equal(next.announcement_events.at(-1)?.previous?.body,'Ready');
  assert.equal(receipt(next.announcements[0],(await reader.load()).announcement_events,'ben').confirmed,false);
});

test('old workspaces accept posts, keep authors and show the most recent first', async () => {
  const data = emptyWorkspace();
  Reflect.deleteProperty(data, 'announcements');
  const store = fixture(data);
  assert.deepEqual((await store.load()).announcements, []);
  const first = await store.insert('announcements', { title: ' News ', body: ' Ready ', author_id: 'other' });
  assert.equal(first.author_id, data.userId);
  assert.equal(first.title, 'News');
  await store.insert('announcements', { title: 'Second', body: 'Update' });
  await store.update('announcements', first.id, { title: 'Revised', author_id: 'other' });
  const posts = recentAnnouncements(await store.load());
  assert.deepEqual(posts.map(post => post.title), ['Second', 'Revised']);
  assert.equal(posts[1].author_id, data.userId);
  await store.remove('announcements', first.id);
  assert.equal((await store.load()).announcements.length, 1);
});

test('announcements reject blank or oversized posts and restrict changes by role', async () => {
  const data = emptyWorkspace();
  const store = fixture(data);
  await assert.rejects(store.insert('announcements', { title: 'News', body: '  ' }));
  await assert.rejects(store.insert('announcements', { title: 'News', body: 'a'.repeat(4001) }));
  const fields = { title: 'News', body: 'Ready' };
  const post = await store.insert('announcements', fields);
  data.announcements = [post];
  for (const role of ['member', 'viewer'] as const) {
    data.members[0].role = role;
    const reader = fixture(data);
    await assert.rejects(reader.insert('announcements', fields));
    await assert.rejects(reader.update('announcements', post.id, fields));
    await assert.rejects(reader.remove('announcements', post.id));
    assert.deepEqual((await reader.load()).announcements, [post]);
  }
});
