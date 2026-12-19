import { useState } from 'react';
import { announcementLimits, bodyText, categories, categoryFields, formatDateTime, newBody, para, postPriorities, postState, validateCategory,
  type Announcement, type BoardData, type BoardActions, type PostOptions, type PostFields } from '@cohivra/shared';
import { RichEditor } from './RichEditor';

export function dateInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0,16);
}
const iso = (date: string) => new Date(date).toISOString();

type Props = Pick<BoardActions, 'pickFiles'|'save'> & { board: BoardData; initial?: Announcement; messageEditor?: boolean; cancel(): void; done(tab: string): void };
export function AnnouncementForm({ board, initial, cancel, done, save, pickFiles, messageEditor }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [o, set] = useState<PostOptions>(initial?.options ?? {});
  const [schedule, setSchedule] = useState(initial && postState(initial) === 'Scheduled' ? dateInput(initial.publish_at) : '');
  const [expiry, setExpiry] = useState(dateInput(initial?.expires_at));
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (patch: PostOptions) => set(old => ({ ...old, ...patch }));
  const audience = o.audience ?? 'workspace';
  const category = o.category ?? categories[0];
  const template = categoryFields[category];
  const meetingPost = category === 'Meeting schedule';
  const meeting = board.meetings?.find(m => m.id === o.meetingId);
  function changeCategory(next: typeof category) {
    setError('');
    update({ category: next, detail: undefined, event: undefined, location: undefined, end: undefined,
      meetingId: undefined, shareMinutes: undefined,
      priority: next === 'Urgent notice' ? 'Urgent' : category === 'Urgent notice' ? 'Normal' : o.priority });
  }
  function linkMeeting(id: string) {
    const selected = board.meetings?.find(m => m.id === id);
    if (selected && (!title.trim() || title === meeting?.title)) setTitle(selected.title.slice(0,120));
    update({ meetingId: id || undefined, shareMinutes: undefined, event: undefined, location: undefined,
      notify: selected ? false : o.notify,
      ...(selected && { project: selected.project_id ?? '', ...(audience === 'project' && {
        recipients: board.projects.find(p=>p.id===selected.project_id)?.people ?? [] }) }) });
  }
  const project = board.projects.find(p => p.id === o.project);
  const recipients = (o.recipients ?? []).filter(id=>id!==board.userId && board.members.some(m=>m.id===id));
  const teams = new Map(board.announcements.flatMap(p => p.options?.audience === 'team' && p.options.team ?
    [[p.options.team,p.options.recipients ?? []] as const] : []));
  const mayDraft = !initial || !!initial.options?.draft;
  const live = initial && !mayDraft && postState(initial) !== 'Scheduled';
  const links = o.links ?? [];
  const validLink = () => {
    try { return /^https?:$/.test(new URL(url.trim()).protocol); } catch { return false; }
  };
  async function submit(draft: boolean) {
    if (busy) return;
    setError('');
    if (!title.trim() || !body.trim()) return setError('Enter a title and fill in the message editor.');
    if (body.length > announcementLimits.body) return setError('Shorten the description to 4,000 characters.');
    if (!draft && !board.feedUnavailable) {
      if (o.meetingId && (!meeting || meeting.status === 'cancelled')) return setError('Choose an available meeting.');
      const issue = validateCategory(o);
      if (issue) return setError(issue);
    }
    if ((audience === 'project' || (!draft && template.project)) && !project) return setError('Choose the project.');
    if (audience === 'team' && !o.team?.trim()) return setError('Name your team.');
    if (audience !== 'workspace' && !recipients.length) return setError('Select at least one recipient.');
    if (url && !validLink()) return setError('Enter a valid http or https link.');
    if (schedule && +new Date(schedule) <= Date.now()) return setError('Choose a future publish time or clear it to publish now.');
    const publish_at = schedule ? iso(schedule) : live ? initial.publish_at || initial.created_at : undefined;
    if (expiry && +new Date(expiry) <= Math.max(Date.now(), publish_at ? Date.parse(publish_at) : 0)) return setError('Expiration must follow publication and be in the future.');
    const options = { ...o, draft, archived: false, audience, team: audience === 'team' ? o.team?.trim() : undefined,
      recipients: audience === 'workspace' ? [] : recipients, links: url ? [...links, url.trim()] : links };
    if (JSON.stringify(options).length > 450000) return setError('Attach large pictures as files instead of pasting them in the description.');
    const fields: PostFields = { title: title.trim(), body: body.trim(), options, expires_at: expiry ? iso(expiry) : null };
    if (publish_at) fields.publish_at = publish_at;
    else if (initial) fields.publish_at = new Date().toISOString();
    setBusy(true);
    try {
      await save(board.feedUnavailable ? { title: fields.title, body: fields.body } : fields, initial?.id);
      done(draft ? 'Drafts' : schedule ? 'Scheduled' : 'Feed');
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  async function attach() {
    setBusy(true); setError('');
    try { const files = await pickFiles(); update({ files: [...(o.files ?? []), ...files] }); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const checklist = [['pinned','Pin announcement'], ['ack','Require acknowledgment'], ['comments','Allow comments'], ['notify','In-app notifications']] as const;
  return <section className="an-compose">
    <header><h2>{initial ? 'Edit announcement' : 'Create announcement'}</h2>
      <button className="an-secondary" disabled={busy} onClick={cancel}>Cancel</button></header>
    <fieldset disabled={busy} className={board.feedUnavailable ? undefined : 'an-form-grid'}>
      <label>Announcement title<input autoFocus value={title} maxLength={120} onChange={e=>setTitle(e.target.value)} placeholder="What should your team know?" /></label>
      {board.feedUnavailable ? <>
        <p>Additional publishing options need a database update.</p>
        <label>Description<textarea value={body} onChange={e=>setBody(e.target.value)} /></label>
      </> : <>
        <div className="an-pair an-kind">
          <label>Category<select value={category} onChange={e=>changeCategory(e.target.value as typeof category)}>
            {categories.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Priority<select value={o.priority} onChange={e=>update({priority:e.target.value as PostOptions['priority']})}>
            {postPriorities.map(c=><option key={c}>{c}</option>)}</select></label>
        </div>
        <div className="an-setup">
          <div className="an-pair">
            <label>Audience<select value={audience} onChange={e=>update({audience:e.target.value as PostOptions['audience'], recipients:e.target.value==='project'?project?.people:[], team:''})}>
              <option value="workspace">Entire workspace</option><option value="project">Specific project</option>
              <option value="team">Team</option><option value="members">Specific members</option></select></label>
            <label>Project<select required={!!template.project || audience==='project'} disabled={!!meeting} value={o.project ?? ''} onChange={e=>update({project:e.target.value, ...(audience==='project' && {recipients:board.projects.find(p=>p.id===e.target.value)?.people ?? []})})}>
              <option value="">{template.project || audience==='project'?'Choose a project':'No project'}</option>
              {board.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          </div>
          {audience==='team' && <label>Team name<input list="an-teams" value={o.team ?? ''} onChange={e=>update({team:e.target.value,recipients:teams.get(e.target.value) ?? recipients})} />
            <datalist id="an-teams">{[...teams.keys()].map(t=><option key={t}>{t}</option>)}</datalist></label>}
          {audience!=='workspace' && <div>
            <p>{audience==='project' && 'Assignees and attendees are preselected. '}Only you and the selected members will see this post.</p>
            <div className="an-options">{board.members.filter(m=>m.id!==board.userId).map(m=><label key={m.id}>
              <input type="checkbox" checked={recipients.includes(m.id)} onChange={e=>update({recipients:e.target.checked?[...recipients,m.id]:recipients.filter(id=>id!==m.id)})} />{m.name}</label>)}</div>
          </div>}
          {meetingPost && !!board.meetings?.length && <label>Link a meeting
            <select value={o.meetingId ?? ''} onChange={e=>linkMeeting(e.target.value)}>
              <option value="">Enter schedule manually</option>
              {board.meetings.filter(m=>m.status!=='cancelled' || m.id===o.meetingId).map(m=>
                <option key={m.id} value={m.id}>{m.title} · {formatDateTime(m.starts_at)}</option>)}
            </select></label>}
          {meetingPost && !meeting && <p>A manual schedule adds a calendar entry. Use New meeting to invite attendees.</p>}
          {meeting && <>
            <p>{formatDateTime(meeting.starts_at)} · The schedule and join details follow the meeting automatically.</p>
            {meeting.minutesId && <div className="an-options"><label><input type="checkbox" checked={!!o.shareMinutes}
              onChange={e=>update({shareMinutes:e.target.checked})} />Include link to meeting minutes</label></div>}
          </>}
          {(template.detail || (template.date && !meeting)) && <div className="an-pair">
            {template.detail && <label>{template.detail}<input required maxLength={180} value={o.detail ?? ''} onChange={e=>update({detail:e.target.value})} /></label>}
            {template.date && !meeting && <label>{template.date}<input required type="datetime-local" value={dateInput(o.event)} onChange={e=>update({event:e.target.value?iso(e.target.value):undefined})} /></label>}
            {meetingPost && !meeting && <label>Location or meeting link<input required value={o.location ?? ''} onChange={e=>update({location:e.target.value})} /></label>}
            {category==='Maintenance' && <label>Maintenance ends<input required type="datetime-local" min={dateInput(o.event)} value={dateInput(o.end)} onChange={e=>update({end:e.target.value?iso(e.target.value):undefined})} /></label>}
          </div>}
        </div>
        <div className="an-writing">
          <div className="an-editor"><strong>{template.description}</strong>
            {messageEditor && <small className="an-count" data-over={body.length > announcementLimits.body || undefined}>
              {body.length.toLocaleString()} / {announcementLimits.body.toLocaleString()}
            </small>}
            <RichEditor message={messageEditor} initial={o.rich ?? newBody((initial?.body ?? '').split('\n').map(line=>para(line)))}
              onChange={rich=>{update({rich});setBody(bodyText(rich));}} placeholder={messageEditor ? 'Write your message…' : template.description+'…'} />
          </div>
          <div className="an-line"><button className="an-secondary" onClick={attach}>Attach files</button>
            <input aria-label="Attachment link" type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://…" />
            <button className="an-secondary" disabled={!validLink()} onClick={()=>{update({links:[...links,url.trim()]});setUrl('');}}>Add link</button></div>
          {o.files?.map((file,i)=><div key={file.path} className="an-line">{file.name}<button onClick={()=>update({files:o.files?.filter((_,j)=>j!==i)})}>Remove file</button></div>)}
          {links.map((link,i)=><div key={i} className="an-line">{link}<button onClick={()=>update({links:links.filter((_,j)=>j!==i)})}>Remove link</button></div>)}
        </div>
        <div className="an-publishing">
          <details open={!!(schedule||expiry)}><summary>Publishing and expiration{!template.date && ' · optional calendar event'}</summary><div className="an-pair">
            {!live && <label>Publish date · empty for now<input type="datetime-local" value={schedule} onChange={e=>setSchedule(e.target.value)} /></label>}
            <label>Expiration date<input type="datetime-local" value={expiry} onChange={e=>setExpiry(e.target.value)} /></label>
            {!template.date && <label>Calendar event<input type="datetime-local" value={dateInput(o.event)} onChange={e=>update({event:e.target.value?iso(e.target.value):undefined})} /></label>}
            {!meetingPost && (o.location || (!template.date && o.event)) && <label>Location<input value={o.location ?? ''} onChange={e=>update({location:e.target.value})} /></label>}
          </div><p>Times use your device’s time zone. Dated events appear on the Cohivra calendar.</p></details>
          <details><summary>Pin, acknowledgment, comments and notifications</summary>
            <div className="an-options">{checklist.map(([k,label])=><label key={k}><input type="checkbox" checked={o[k] ?? (k==='comments'||k==='notify')} onChange={e=>update({[k]:e.target.checked})} />{label}</label>)}</div>
            </details>
        </div>
      </>}
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <footer><small>{board.local?'Saved on this device only':audience==='workspace'?'Everyone in '+board.name:recipients.filter(id=>id!==board.userId).length+' recipients + you'}</small>
      {mayDraft && !board.feedUnavailable && <button className="an-secondary" disabled={busy} onClick={()=>void submit(true)}>Save draft</button>}
      <button className="an-primary" disabled={busy} onClick={()=>void submit(false)}>{busy?'Working…':schedule?'Schedule':initial && postState(initial)==='Archived'?'Republish':live?'Save changes':'Publish'}</button>
    </footer>
  </section>;
}
