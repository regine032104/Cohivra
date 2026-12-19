create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  author_id uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 120 and title ~ '[^[:space:]]'),
  body text not null check (char_length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index announcements_workspace_date on public.announcements(workspace_id, created_at, id);
create index announcements_author on public.announcements(author_id);
alter table public.announcements enable row level security;
revoke all on public.announcements from public, anon, authenticated;
grant select, delete, insert(workspace_id, title, body), update(title, body) on public.announcements to authenticated;

create policy "members read announcements" on public.announcements for select to authenticated
  using (private.is_member(workspace_id));
create policy "managers publish announcements" on public.announcements for insert to authenticated
  with check (private.role_in(workspace_id) in ('owner','admin') and author_id = (select auth.uid()));
create policy "managers edit their own announcements" on public.announcements for update to authenticated
  using (private.role_in(workspace_id) in ('owner','admin') and author_id = (select auth.uid()));
create policy "managers remove announcements" on public.announcements for delete to authenticated
  using (private.role_in(workspace_id) in ('owner','admin'));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.announcements;
  end if;
end $$;
