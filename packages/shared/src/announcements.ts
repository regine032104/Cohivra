import type { Announcement, AnnouncementEvent, Meeting, Snapshot } from './types';
import type { PageBody } from './richtext';
import { localDate } from './domain';
import type { AppNotification } from './notifications';

export const categories = ['General announcement', 'Meeting schedule', 'Deadline reminder', 'Project update',
  'Changes and revisions', 'Deployment update', 'Urgent notice', 'Milestones and achievements', 'Maintenance'] as const;
export const postPriorities = ['Normal', 'Important', 'Urgent'] as const;
export type PostFile = { name: string; path: string; mime: string };
export type PostOptions = {
  category?: typeof categories[number]; priority?: typeof postPriorities[number];
  project?: string; audience?: 'workspace' | 'project' | 'team' | 'members'; recipients?: string[]; team?: string;
  draft?: boolean; archived?: boolean; pinned?: boolean; comments?: boolean; ack?: boolean; notify?: boolean;
  event?: string; location?: string; rich?: PageBody; links?: string[]; files?: PostFile[];
  detail?: string; end?: string; meetingId?: string; shareMinutes?: boolean;
};
type CategoryFields = { description: string; date?: string; detail?: string; project?: boolean };
export const categoryFields: Record<typeof categories[number], CategoryFields> = {
  'General announcement': { description: 'Message' },
  'Meeting schedule': { description: 'Agenda or preparation', date: 'Meeting date and time' },
  'Deadline reminder': { description: 'Submission instructions', date: 'Due date and time', detail: 'Deliverable' },
  'Project update': { description: 'Progress and next steps', project: true },
  'Changes and revisions': { description: 'What changed and what to do next', detail: 'Affected feature or document', date: 'Effective date' },
  'Deployment update': { description: 'Release notes', detail: 'Version or environment', date: 'Deployment date and time', project: true },
  'Urgent notice': { description: 'Impact and instructions', detail: 'Action required' },
  'Milestones and achievements': { description: 'What the team achieved', detail: 'Milestone', date: 'Achievement date' },
  'Maintenance': { description: 'Expected impact and workarounds', detail: 'Affected service', date: 'Maintenance starts' },
};
export function validateCategory(o: PostOptions) {
  const fields = categoryFields[o.category ?? categories[0]];
  if (fields.project && !o.project) return 'Choose the project.';
  if (fields.detail && !o.detail?.trim()) return 'Complete the “' + fields.detail + '” field.';
  if (o.category === 'Meeting schedule' && o.meetingId) return;
  if (fields.date && !Number.isFinite(Date.parse(o.event ?? ''))) return 'Choose a date and time for “' + fields.date + '”.';
  if (o.category === 'Meeting schedule' && !o.location?.trim()) return 'Enter a location or meeting link.';
  if (o.category === 'Maintenance' && !(Date.parse(o.end ?? '') > Date.parse(o.event ?? ''))) return 'Maintenance must end after it starts.';
}

export type HubMeeting = Pick<Meeting,'id'|'title'|'starts_at'|'duration_minutes'|'location'|'video_link'|'project_id'|'status'> & { minutesId?: string };

/** Keep calendar entries and reminders on the meeting itself. */
export function meetingPost(meeting: Meeting): PostFields {
  return {
    title: meeting.title.slice(0,announcementLimits.title),
    body: 'See the meeting details below for the current schedule.',
    options: { category: 'Meeting schedule', meetingId: meeting.id, project: meeting.project_id ?? undefined,
      audience: 'workspace', notify: false },
  };
}
export type PostFields = Pick<Announcement, 'title' | 'body' | 'options' | 'publish_at' | 'expires_at'>;
export type ResponseKind = Exclude<AnnouncementEvent['kind'], 'history'>;
export type BoardData = Pick<Snapshot,'userId'|'announcements'|'announcement_events'|'feedUnavailable'|'announcementsUnavailable'> & {
  name: string; local: boolean; manager: boolean; canEdit: boolean;
  members: { id: string; name: string; position?: string | null }[];
  projects: { id: string; name: string; people: string[] }[];
  meetings?: HubMeeting[];
};
export type BoardActions = {
  save: (fields: PostFields, id?: string) => Promise<void>;
  erase: (id: string) => Promise<void>;
  respond: (id: string, kind: ResponseKind, revision: number, body?: string) => Promise<void>;
  makeTask: (title: string, project: string, assignee: string, due: string, priority: string) => Promise<void>;
  openFile: (file: PostFile) => Promise<void>;
  pickFiles: () => Promise<PostFile[]>;
  calendar: (contents: string) => Promise<void>;
  openLink: (url: string) => Promise<void>;
};
export function postState(post: Announcement, now = Date.now()) {
  if (post.options?.draft) return 'Drafts';
  if (post.options?.archived || (post.expires_at && Date.parse(post.expires_at) <= now)) return 'Archived';
  if (post.publish_at && Date.parse(post.publish_at) > now) return 'Scheduled';
  return 'Feed';
}

export function visiblePost(post: Announcement, user: string, now = Date.now()) {
  if (post.author_id === user) return true;
  if (post.options?.draft || (post.publish_at && Date.parse(post.publish_at) > now)) return false;
  return !post.options?.audience || post.options.audience === 'workspace' || !!post.options.recipients?.includes(user);
}

export const postDate = (p: Announcement) => p.publish_at || p.created_at;
export function filterPosts(data: BoardData, filter: { tab: string; search: string; project: string; category: string; priority: string; date: string }, now: number) {
  const q = filter.search.trim().toLowerCase();
  return data.announcements.filter(p => {
    const o = p.options ?? {};
    return visiblePost(p, data.userId, now) && postState(p, now) === filter.tab &&
      (!q || (p.title + ' ' + p.body).toLowerCase().includes(q)) &&
      (!filter.project || o.project === filter.project) &&
      (!filter.category || (o.category ?? categories[0]) === filter.category) &&
      (!filter.priority || (o.priority ?? 'Normal') === filter.priority) &&
      (!filter.date || localDate(new Date(postDate(p))) === filter.date);
  }).reverse().sort((a,b) => Date.parse(postDate(b)) - Date.parse(postDate(a)));
}

export function receipt(post: Announcement, events: AnnouncementEvent[], user: string) {
  const mine = events.filter(e => e.announcement_id === post.id && e.revision === (post.revision ?? 1) && e.actor_id === user);
  const confirmed = mine.some(e => e.kind === 'ack');
  return { seen: confirmed || mine.some(e => e.kind === 'read'), confirmed };
}

export const announcementLimits = { title: 120, body: 4000 };

export function canPublish(data: Snapshot) {
  const role = data.members.find(m => m.user_id === data.userId)?.role;
  return !data.announcementsUnavailable && (role === 'owner' || role === 'admin');
}

export function announcementFields({ title = '', body = '' }: Partial<Announcement>) {
  title = title.trim();
  body = body.trim();
  if (!title || !body) throw new Error('Enter a title and message.');
  if (title.length > announcementLimits.title || body.length > announcementLimits.body) {
    throw new Error('The announcement is too long.');
  }
  return { title, body };
}

export function recentAnnouncements(data: Snapshot, now = Date.now()) {
  return (data.announcements ?? []).filter(post => visiblePost(post, data.userId, now) && postState(post, now) === 'Feed')
    .reverse().sort((a,b) => Number(!!b.options?.pinned) - Number(!!a.options?.pinned) || Date.parse(postDate(b)) - Date.parse(postDate(a)));
}

/** Derive alerts only from posts this person can currently see. Never copy private titles into the general inbox. */
export function announcementAlerts(data: Snapshot, now = Date.now()): AppNotification[] {
  const alerts: AppNotification[] = [];
  for (const p of recentAnnouncements(data, now)) {
    if (p.author_id === data.userId || !p.options || data.feedUnavailable) continue;
    const events = (data.announcement_events ?? []).filter(e=>e.announcement_id===p.id && e.revision===(p.revision ?? 1));
    const { confirmed, seen } = receipt(p,events,data.userId);
    const reminder = p.options.ack && !confirmed ? events.filter(e=>e.kind==='remind').at(-1) : undefined;
    if (!reminder && (p.options.notify===false || seen)) continue;
    const id = 'announcement:'+p.id+':'+(reminder?.id ?? p.revision ?? 1);
    if (events.some(e=>e.kind==='dismiss' && e.actor_id===data.userId && e.body===id)) continue;
    alerts.push({id, kind:'announcement', title:reminder?'Acknowledgment requested':'New announcement', body:p.title,
      link:'/announcements?post='+p.id, created_at:reminder?.created_at ?? postDate(p), read_at:null, dedupe_key:id,
      task_id:null, meeting_id:null, project_id:p.options.project || null, data:{} });
  }
  return alerts.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
}
