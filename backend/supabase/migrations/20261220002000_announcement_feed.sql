-- Preserve existing posts as published workspace announcements.
alter table public.announcements
  add column options jsonb not null default '{}' check (jsonb_typeof(options) = 'object' and octet_length(options::text) <= 524288),
  add column publish_at timestamptz,
  add column expires_at timestamptz,
  add column revision integer not null default 1,
  add constraint announcement_dates check (expires_at is null or expires_at > publish_at);
-- Loading historical posts must not deliver fresh alerts to the workspace.
update public.announcements set publish_at=created_at, options='{"notify":false}' where publish_at is null;
alter table public.announcements alter column publish_at set default now(), alter column publish_at set not null;
grant insert(options,publish_at,expires_at), update(options,publish_at,expires_at) on public.announcements to authenticated;

alter policy "members read announcements" on public.announcements using (
  private.is_member(workspace_id) and (
    author_id = (select auth.uid()) or (
      coalesce(options->>'draft','false') = 'false' and publish_at <= now()
      and (coalesce(options->>'audience','workspace') = 'workspace'
           or (options->'recipients') ? (select auth.uid())::text)
    )
  )
);

create table public.announcement_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  actor_id uuid default auth.uid() references public.profiles(id) on delete set null,
  kind text not null check(kind in ('read','ack','like','unlike','comment','remind','history','dismiss')),
  body text not null default '' check(char_length(body) <= 2000),
  revision integer not null,
  previous jsonb,
  created_at timestamptz not null default now()
);
create index announcement_events_scope on public.announcement_events(workspace_id,created_at,id);
create index announcement_events_post on public.announcement_events(announcement_id,revision);
create index announcement_events_actor on public.announcement_events(actor_id);
create unique index announcement_single_receipt on public.announcement_events(announcement_id,actor_id,kind,revision)
  where kind in ('read','ack');
alter table public.announcement_events enable row level security;
revoke all on public.announcement_events from public, anon, authenticated;
grant select, insert(workspace_id,announcement_id,kind,body,revision) on public.announcement_events to authenticated;
create policy "activity follows post visibility" on public.announcement_events for select to authenticated
using (exists (select from public.announcements a where a.id=announcement_id and a.workspace_id=announcement_events.workspace_id
  and (case when kind='history' then a.author_id=(select auth.uid())
            when kind in ('ack','read','dismiss') then actor_id=(select auth.uid()) or private.role_in(a.workspace_id) in ('owner','admin')
            else true end)));
create policy "respond to published posts" on public.announcement_events for insert to authenticated
with check (actor_id=(select auth.uid()) and exists (
  select from public.announcements a where a.id=announcement_id and a.workspace_id=announcement_events.workspace_id
  and a.revision=announcement_events.revision and a.publish_at <= now()
  and coalesce(a.options->>'draft','false')='false' and (
    kind in ('read','dismiss') or (
      coalesce(a.options->>'archived','false')='false' and (a.expires_at is null or a.expires_at > now())
      and (kind in ('like','unlike')
        or (kind='comment' and announcement_events.body ~ '[^[:space:]]' and coalesce(a.options->>'comments','true')='true')
        or (kind='ack' and a.options->>'ack'='true')
        or (kind='remind' and a.options->>'ack'='true' and private.role_in(a.workspace_id) in ('owner','admin')))
    )
  )
));

create function private.announcement_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.options->>'project' <> '' and not exists (
    select from public.projects where id::text=new.options->>'project' and workspace_id=new.workspace_id
  ) then raise exception 'Choose a project in this workspace'; end if;
  if coalesce(new.options->>'audience','workspace') <> 'workspace' then
    if jsonb_typeof(new.options->'recipients') is distinct from 'array'
      or jsonb_array_length(new.options->'recipients')=0
      or exists (select from jsonb_array_elements_text(new.options->'recipients') r
        where not exists(select from public.workspace_members m where m.workspace_id=new.workspace_id and m.user_id::text=r))
    then raise exception 'Select workspace members'; end if;
  end if;
  if exists(select from jsonb_array_elements(new.options->'files') f where split_part(f->>'path','/',1)<>new.workspace_id::text
    or split_part(f->>'path','/',2)<>new.author_id::text) then raise exception 'Invalid attachment'; end if;
  if tg_op='UPDATE' then
    insert into public.announcement_events(workspace_id,announcement_id,actor_id,kind,revision,previous)
    values (old.workspace_id,old.id,old.author_id,'history',old.revision,to_jsonb(old));
    if (old.title,old.body,old.options - array['pinned','archived'],old.publish_at,old.expires_at)
      is distinct from (new.title,new.body,new.options - array['pinned','archived'],new.publish_at,new.expires_at)
    then new.revision:=old.revision+1; end if;
  end if;
  return new;
end $$;
create trigger announcement_change before insert or update on public.announcements
  for each row execute function private.announcement_change();

insert into storage.buckets(id,name,public,file_size_limit) values ('announcement-files','announcement-files',false,10485760);
create policy "announcement file upload" on storage.objects for insert to authenticated
  with check (bucket_id='announcement-files' and private.role_in(private.workspace_of(name)) in ('owner','admin')
    and split_part(name,'/',2)=(select auth.uid())::text);
create policy "announcement file access" on storage.objects for select to authenticated
  using (bucket_id='announcement-files' and exists (
    select from public.announcements a where a.workspace_id=private.workspace_of(storage.objects.name)
    and a.options->'files' @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
  ));
do $$ begin
  if exists(select from pg_publication where pubname='supabase_realtime') then
    alter publication supabase_realtime add table public.announcement_events;
  end if;
end $$;
