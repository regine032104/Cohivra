import { useEffect, useRef, useState } from 'react';
import { categories, categoryFields, filterPosts, formatDateTime, htmlOf, localDate, postDate, postPriorities, postState, receipt, safeLink,
  type Announcement, type BoardActions, type BoardData } from '@cohivra/shared';
import { AnnouncementForm } from './AnnouncementForm';

export type BoardProps = BoardActions & { board: BoardData; initialId?: string; compose?: number; messageEditor?: boolean;
  openMinutes?: (meetingId: string, pageId: string) => Promise<void> };
const empty = { search:'', project:'', category:'', priority:'', date:'' };
function eventFile(p: Announcement) {
  const clean = (v: string) => v.replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,'\\n').replace(/[;,]/g, c=>'\\'+c);
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Cohivra//Announcements//EN','BEGIN:VEVENT',
    'UID:'+clean(p.options?.meetingId || p.id)+'@cohivra','DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(new Date(p.options!.event!)),
    ...(p.options?.end ? ['DTEND:'+stamp(new Date(p.options.end))] : []),
    'SUMMARY:'+clean(p.title),'LOCATION:'+clean(p.options?.location ?? ''),'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}

export function AnnouncementBoard(props: BoardProps) {
  const { board: b, initialId } = props;
  const [editor, edit] = useState<Announcement | 'new' | null>(null);
  const [tab, setTab] = useState('Feed');
  const [filter, setFilter] = useState(empty);
  const [now, tick] = useState(Date.now);
  const [filters, toggle] = useState(false);
  const [notice, say] = useState('');
  useEffect(()=>{ if (props.compose && b.manager) { edit('new'); say(''); window.scrollTo(0,0); } },[props.compose,b.manager]);
  useEffect(()=>{const interval = setInterval(()=>tick(Date.now()),15000); return ()=>clearInterval(interval);},[]);
  const change = (patch: Partial<typeof filter>) => setFilter(old=>({...old,...patch}));
  const selected = [filter.project, filter.category, filter.priority, filter.date].filter(Boolean).length;
  const posts = filterPosts(b, { ...filter, tab }, now);
  const groups: [string,Announcement[]][] = tab==='Feed' ? [
    ['Pinned',posts.filter(p=>p.options?.pinned)],['Recent',posts.filter(p=>!p.options?.pinned)],
  ] : [[tab,posts]];
  function top() { window.scrollTo(0,0); }
  function openEditor(post: Announcement | 'new') { say(''); edit(post); top(); }
  if (b.announcementsUnavailable) return <p>Announcements need a database update.</p>;
  return <div className="an-board">
    {editor ? <AnnouncementForm board={b} initial={editor==='new'?undefined:editor} save={props.save} pickFiles={props.pickFiles} messageEditor={props.messageEditor}
      cancel={()=>edit(null)} done={next=>{edit(null);setFilter(empty);setTab(next);tick(Date.now());say(next==='Drafts'?'Draft saved.':next==='Scheduled'?'Announcement scheduled.':'Announcement saved.');top();}} /> : <>
      <div className="an-toolbar">
        <div className="an-controls">
          <input type="search" aria-label="Search announcements" placeholder="Search announcements" value={filter.search} onChange={e=>change({search:e.target.value})} />
          <button className="an-secondary" aria-expanded={filters} onClick={()=>toggle(!filters)}>Filters{selected?' ('+selected+')':''}</button>
          {b.manager && props.compose === undefined && <button className="an-primary" aria-label="Create announcement" onClick={()=>openEditor('new')}><span aria-hidden="true">＋</span><span className="an-wide">Create announcement</span></button>}
        </div>
        {filters && <div className="an-filters">
          <label>Project<select value={filter.project} onChange={e=>change({project:e.target.value})}><option value="">All projects</option>
            {b.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Category<select value={filter.category} onChange={e=>change({category:e.target.value})}><option value="">All categories</option>
            {categories.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Priority<select value={filter.priority} onChange={e=>change({priority:e.target.value})}><option value="">All priorities</option>
            {postPriorities.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Publish date<input type="date" value={filter.date} onChange={e=>change({date:e.target.value})}/></label>
          <button onClick={()=>setFilter(empty)}>Reset</button>
        </div>}
        <div className="an-tabs">{['Feed',...(b.manager?['Drafts','Scheduled']:[]),'Archived'].map(t=>
          <button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);say('');}}>{t}</button>)}</div>
      </div>
      {notice && <p role="status">{notice}</p>}
      {groups.map(([name,list])=>!!list.length && <section key={name}>
        <h2 className="an-section">{name} <small>{list.length}</small></h2>
        {list.map(post=><Entry key={post.id} {...props} post={post} initialId={initialId} edit={()=>openEditor(post)} />)}
      </section>)}
      {!posts.length && <div className="an-empty">{selected || filter.search ? <>No matching announcements. <button onClick={()=>setFilter(empty)}>Clear filters</button></>
        : tab==='Feed'?'No announcements yet.':tab==='Drafts'?'No drafts.':'No '+tab.toLowerCase()+' announcements.'}</div>}
    </>}
  </div>;
}

function Entry({ board:b, post:p, edit, initialId, save, erase, respond, makeTask, openFile, calendar, openLink, openMinutes }: BoardProps & { post: Announcement; edit(): void }) {
  const saved = p.options ?? {};
  const meeting = saved.meetingId ? b.meetings?.find(m=>m.id===saved.meetingId) : undefined;
  const o = saved.meetingId ? { ...saved, event: meeting?.status==='cancelled'?undefined:meeting?.starts_at, location: meeting?.location,
    end: meeting?.duration_minutes ? new Date(Date.parse(meeting.starts_at) + meeting.duration_minutes * 60000).toISOString() : undefined } : saved;
  const link = o.category==='Meeting schedule' && o.event ? (meeting?.video_link || o.location || '').trim() : '';
  const join = /^https?:\/\//i.test(link) ? link : '';
  const fields = categoryFields[o.category ?? categories[0]];
  const revision = p.revision ?? 1;
  const mine = p.author_id===b.userId;
  const active = postState(p)==='Feed';
  const readable = active || postState(p)==='Archived';
  const events = b.announcement_events.filter(e=>e.announcement_id===p.id);
  const status = receipt(p,events,b.userId);
  const author = b.members.find(m=>m.id===p.author_id);
  const project = b.projects.find(project=>project.id===o.project);
  const members = b.members.filter(m=>m.id===p.author_id || !o.audience || o.audience==='workspace' || o.recipients?.includes(m.id));
  const people = members.map(m=>({...m,...receipt(p,events,m.id)}));
  const pending = people.filter(m=>!m.confirmed && m.id!==p.author_id);
  const comments = events.filter(e=>e.kind==='comment');
  const likes = new Set<string|null>();
  for (const e of events) {
    if (e.kind==='like') likes.add(e.actor_id);
    if (e.kind==='unlike') likes.delete(e.actor_id);
  }
  const [expanded, expand] = useState(initialId===p.id);
  const [panel, show] = useState('');
  const [managing, manage] = useState(false);
  const [busy, lock] = useState(false);
  const [note, say] = useState('');
  const [error, fail] = useState('');
  const [comment, write] = useState('');
  const [taskTitle,title] = useState(p.title);
  const [taskProject,choose] = useState(project?.id ?? b.projects[0]?.id ?? '');
  const [owner,assign] = useState(b.userId);
  const [date,due] = useState(o.event?localDate(new Date(o.event)):'');
  const item = useRef<HTMLElement>(null);
  const sent = useRef(0);
  useEffect(()=>{if (initialId===p.id) item.current?.scrollIntoView({block:'center'});},[initialId,p.id]);
  useEffect(()=>{
    if (!expanded) { sent.current=0; return; }
    if (!readable || b.feedUnavailable || status.seen || sent.current===revision) return;
    sent.current=revision;
    void respond(p.id,'read',revision).catch(()=>fail('Could not save the read receipt. Reopen this post to retry.'));
  },[expanded,readable,b.feedUnavailable,status.seen,p.id,respond,revision]);
  async function run(fn:()=>Promise<void>,message='') {
    if(busy)return;
    lock(true);fail('');say('');
    try {await fn();say(message);} catch(e){fail((e as Error).message || 'Please try again.');}
    finally {lock(false);}
  }
  const toggle = (key:string)=>{show(panel===key?'':key);say('');fail('');};
  const react = (kind:Parameters<BoardActions['respond']>[1])=>respond(p.id,kind,revision);
  const details = (key:string,label:string)=><button aria-expanded={panel===key} onClick={()=>toggle(key)}>{label}</button>;
  const priority = o.priority ?? 'Normal';
  return <article ref={item} className="an-entry">
    <button className="an-summary" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
      <span className="an-meta">
        <span className="an-tag">{o.category ?? categories[0]}</span>
        <span data-priority={priority}>{priority}</span>
        {project && <span>{project.name}</span>}
        {readable && !b.feedUnavailable && <span className="an-read" data-unread={!status.seen}>{status.seen?'Read':'● Unread'}</span>}
      </span>
      <strong>{p.title}</strong>
      <span className="an-meta">{[author?.name ?? 'Former member',author?.position,formatDateTime(postDate(p)),revision>1?'Edited':''].filter(Boolean).join(' · ')}</span>
      {!expanded && <span className="an-excerpt">{p.body}</span>}
      <span className="an-meta">{!expanded && <>
        {o.ack && <span>{status.confirmed?'Acknowledged':'Acknowledgment required'}</span>}
        {!!likes.size && <span>{likes.size} reactions</span>}
        {!!comments.length && <span>{comments.length} comments</span>}
      </>}<span className="an-more">{expanded?'Collapse ↑':'Read more →'}</span></span>
    </button>
    {expanded && <div className="an-details">
      {o.rich ? <div className="an-rich" onClick={e=>{const a=(e.target as HTMLElement).closest('a'); if(a){e.preventDefault();if(safeLink(a.href))void run(()=>openLink(a.href));}}}
        dangerouslySetInnerHTML={{__html:htmlOf(o.rich.doc)}} /> : <p style={{whiteSpace:'pre-wrap'}}>{p.body}</p>}
      {o.detail && <p><b>{fields?.detail}</b> · {o.detail}</p>}
      {o.meetingId && !o.event && <p>{meeting ? 'Meeting cancelled' : 'Meeting unavailable'}</p>}
      {o.event && <div className="an-event">{fields?.date && fields.date+' · '}{formatDateTime(o.event)}{o.end && ' – '+formatDateTime(o.end)}
        {o.location && o.location!==join && ' · '+o.location}
        {join && <button onClick={()=>void run(()=>openLink(join))}>Join meeting</button>}
        <button onClick={()=>void run(()=>calendar(eventFile({...p,options:{...o,location:join||o.location}})))}>Add to calendar</button></div>}
      {o.shareMinutes && meeting?.minutesId && openMinutes && <button className="an-file" onClick={()=>void run(()=>openMinutes(meeting.id,meeting.minutesId!))}>Open meeting minutes</button>}
      {o.files?.map(file=><button key={file.path} className="an-file" onClick={()=>void run(()=>openFile(file))}>↓ {file.name}</button>)}
      {o.links?.map((link,i)=>safeLink(link) && <button key={i} className="an-file" onClick={()=>void run(()=>openLink(link))}>{link} ↗</button>)}
      <fieldset disabled={busy} className="an-actions">
        {active && !b.feedUnavailable && <>
          {o.ack && <button className="an-primary" disabled={status.confirmed} onClick={()=>void run(()=>react('ack'))}>{status.confirmed?'✓ Acknowledged':'Acknowledge'}</button>}
          <button aria-pressed={likes.has(b.userId)} onClick={()=>void run(()=>react(likes.has(b.userId)?'unlike':'like'))}>{likes.has(b.userId)?'Liked':'Like'} · {likes.size}</button>
          {o.comments!==false && details('comments','Comments · '+comments.length)}
          {b.manager && details('people','Seen '+people.filter(m=>m.seen).length+'/'+people.length)}
          {b.canEdit && !!b.projects.length && details('task','Convert to task')}
        </>}
        {b.manager && active && <button aria-expanded={managing} onClick={()=>{manage(!managing);show('');}}>Manage {managing?'↑':'↓'}</button>}
      </fieldset>
      {b.manager && (!active || managing) && <fieldset disabled={busy} className="an-actions an-management">
        {mine && <>
          <button onClick={edit}>Edit</button>
          {!b.feedUnavailable && details('history','History')}
          {active && !b.feedUnavailable && <button onClick={()=>void run(()=>save({title:p.title,body:p.body,options:{...saved,pinned:!o.pinned}},p.id))}>{o.pinned?'Unpin':'Pin'}</button>}
          {active && !b.feedUnavailable && <button onClick={()=>void run(()=>save({title:p.title,body:p.body,options:{...saved,archived:true}},p.id))}>Archive</button>}
        </>}
        {details('delete','Delete')}
      </fieldset>}
      {panel==='delete' && <div className="an-line">Delete for everyone?<button onClick={()=>toggle('delete')}>Cancel</button>
        <button disabled={busy} onClick={()=>void run(()=>erase(p.id))}>Confirm delete</button></div>}
      {panel==='comments' && <div>{comments.map(c=><p key={c.id}><b>{b.members.find(m=>m.id===c.actor_id)?.name ?? 'Former member'}</b> · {formatDateTime(c.created_at)}<br/>{c.body}</p>)}
        <div className="an-line"><input aria-label="Comment" placeholder="Write a comment" value={comment} maxLength={2000} onChange={e=>write(e.target.value)} />
          <button disabled={busy||!comment.trim()} onClick={()=>void run(async()=>{await respond(p.id,'comment',revision,comment.trim());write('');})}>Post comment</button></div></div>}
      {panel==='people' && <div>{people.map(m=><p key={m.id}>{m.name} · {m.confirmed?'Acknowledged':m.seen?'Seen':'Unread'}</p>)}
        {o.ack && !!pending.length && <button disabled={busy} onClick={()=>void run(()=>react('remind'),'In-app reminder sent to pending recipients.')}>Send reminder ({pending.length})</button>}</div>}
      {panel==='history' && <div>{events.some(e=>e.previous)?events.filter(e=>e.previous).reverse().map(e=><details key={e.id}><summary>{formatDateTime(e.created_at)} · {e.previous!.title}</summary><p>{e.previous!.body}</p></details>):'No previous versions.'}</div>}
      {panel==='task' && <div className="an-pair">
        <label>Task name<input value={taskTitle} onChange={e=>title(e.target.value)} /></label>
        <label>Project<select value={taskProject} onChange={e=>choose(e.target.value)}>{b.projects.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label>Assign to<select value={owner} onChange={e=>assign(e.target.value)}>{b.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label>Due date<input type="date" value={date} onChange={e=>due(e.target.value)} /></label>
        <small>Task titles are visible across the workspace.</small>
        <button className="an-primary" disabled={busy||!taskTitle.trim()} onClick={()=>void run(async()=>{await makeTask(taskTitle.trim(),taskProject,owner,date,priority);show('');},'Task created.')}>Create task</button>
      </div>}
      {note && <p role="status">{note}</p>}{error && <p role="alert">{error}</p>}
    </div>}
  </article>;
}
