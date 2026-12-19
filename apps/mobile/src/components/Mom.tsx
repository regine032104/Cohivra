import {
  actionItems, actionRows, attendanceRows, bodyText, formatDateTime, loadBody, memberName, MOM_LABELS, momBody, momPrompt, momState,
  meetingSources, projectKey, safeFileName, savePage, syncActions, toCsv, type Meeting,
} from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { openDocument, shareFile, useMinutes } from '../lib/documents';
import { shareWork } from '../lib/share';
import { Pill } from './Board';
import { workColors } from '../lib/palette';
import { Button, Card, Heading, T, useColors } from './ui';

/** Minutes of meeting: a document that starts from what was recorded and stays fully editable. */
export function Mom({ meeting }: { meeting: Meeting }) {
  const { data, store, update, insert, fail, canEdit } = useWorkspace();
  const minutes = useMinutes();
  const [more, setMore] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const page = data.pages.find((p) => p.meeting_id === meeting.id && p.kind === 'mom');
  const state = momState(meeting);
  const status = workColors(useColors());
  const momColors = { missing: status.backlog, draft: status.in_progress, done: status.done };
  const approved = !!meeting.approved_at;
  const file = safeFileName(meeting.title) || 'meeting';

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(''), 5000);
    return () => clearTimeout(timer);
  }, [note]);

  async function work(task: () => Promise<unknown>) {
    setBusy(true);
    try { await task(); } catch (e) { fail(e); }
    setBusy(false);
  }
  const start = (blank: boolean) => work(() => minutes.open(meeting, blank));
  const text = async () => bodyText(await loadBody(store, page!.id));
  const copy = (what: () => Promise<string>, done: string) => work(async () => { await Clipboard.setStringAsync(await what()); setNote(done); });
  const prompt = async () => momPrompt(data, meeting, (await text()) || [meeting.agenda, meeting.minutes, meeting.decisions].filter(Boolean).join('\n\n'));
  const makeTasks = () => work(async () => {
    const items = actionItems((await loadBody(store, page!.id)).doc, data.members);
    if (!items.length) return setNote('No action items found. List them under the “Action items” heading.');
    const { create: fresh, finish } = syncActions(items, data.tasks.filter((t) => t.meeting_id === meeting.id));
    if (!fresh.length && !finish.length) return setNote('Tasks already match the action items.');
    const projectId = fresh.length ? meeting.project_id ?? data.projects[0]?.id ?? (await insert('projects', { name: 'General', key: projectKey('General', []) }))?.id : '';
    let added = 0;
    for (const item of fresh) {
      if (!projectId || !(await insert('tasks', { title: item.title, project_id: projectId, meeting_id: meeting.id, assignee_id: item.assignee, due_date: item.due, status: item.done ? 'done' : 'todo' }))) return;
      added += 1;
    }
    for (const task of finish) if (!(await update('tasks', task.id, { status: 'done' }))) return;
    setNote(`${added} ${added === 1 ? 'task' : 'tasks'} added${finish.length ? `, ${finish.length} marked done` : ''}.`);
  });
  const rebuild = () => Alert.alert('Write the minutes again?', 'They are rebuilt from the latest details, notes and action items. What is there now is kept in Earlier versions.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Rebuild', onPress: () => void work(async () => {
      const previous = (await loadBody(store, page!.id)).doc;
      const rebuilt = momBody(data, meeting, { ...await meetingSources(store, data.pages, meeting.id), previous });
      if (await update('pages', page!.id, await savePage(store, page!, rebuilt, true))) setNote('The minutes were rebuilt.');
    }) },
  ]);
  const approve = () => work(() => update('meetings', meeting.id, approved ? { approved_at: null, approved_by: null } : { has_mom: true, approved_at: new Date().toISOString(), approved_by: data.userId }));
  const csv = (name: string, rows: string[][]) => work(() => shareFile(`${file}-${name}.csv`, 'text/csv', toCsv(rows)));
  const share = () => work(async () => shareWork(await store.load(), store, { projects: [], meetings: [meeting.id] }, meeting.title));

  return (
    <>
      <Heading>Minutes of meeting</Heading>
      {!page ? (
        <>
          <Card><T tone="muted">Start with the agenda, notes and linked tasks.</T></Card>
          {canEdit && <Button label="Create minutes" disabled={busy} onPress={() => void start(false)} />}
          {canEdit && <Button label="Start blank" kind="quiet" disabled={busy} onPress={() => void start(true)} />}
        </>
      ) : (
        <>
          <Card>
            <View style={{ alignSelf: 'flex-start' }}><Pill label={MOM_LABELS[state]} colors={momColors[state]} /></View>
            {approved && <T tone="muted" size="caption">Approved by {memberName(data, meeting.approved_by ?? null)}, {formatDateTime(meeting.approved_at!)}</T>}
            <T>{page.excerpt || 'Nothing written yet.'}</T>
          </Card>
          <Button label="Open minutes" onPress={() => openDocument(page.id)} />
          {!!note && <T tone="accent">{note}</T>}
          {canEdit && <Button label={approved ? 'Reopen to edit' : 'Approve minutes'} kind="quiet" disabled={busy} onPress={() => void approve()} />}
          {canEdit && <Button label="Make tasks from action items" kind="quiet" disabled={busy} onPress={() => void makeTasks()} />}
          <Button label={more ? "Fewer options" : "Copy, export and rebuild"} kind="quiet" onPress={() => setMore(!more)} />
          {more && <>
            <Button label="Copy all" kind="quiet" disabled={busy} onPress={() => void copy(text, 'Minutes copied.')} />
            <Button label="Copy AI prompt" kind="quiet" disabled={busy} onPress={() => void copy(prompt, 'Prompt copied. Paste it into an AI chat tool, and check its answer before using it.')} />
            <Button label="Action items (CSV)" kind="quiet" disabled={busy} onPress={() => void csv('action-items', actionRows(data, meeting.id))} />
            <Button label="Attendance (CSV)" kind="quiet" disabled={busy} onPress={() => void csv('attendance', attendanceRows(data, meeting))} />
            <Button label="Send view-only page" kind="quiet" disabled={busy} onPress={() => void share()} />
            {canEdit && !approved && <Button label="Rebuild from meeting" kind="quiet" disabled={busy} onPress={rebuild} />}
          </>}
          <T tone="muted" size="caption">In action items, type @name to assign and “due 2026-12-31” to set a date.</T>
        </>
      )}
    </>
  );
}
