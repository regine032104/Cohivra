-- Chat has its own history. Do not include messages in the workspace snapshot.
create table public.workspace_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);

create index workspace_messages_recent on public.workspace_messages(workspace_id, created_at desc, id desc);
create index workspace_messages_author on public.workspace_messages(author_id);
alter table public.workspace_messages enable row level security;
revoke all on public.workspace_messages from anon, authenticated;
grant select, insert(workspace_id, body) on public.workspace_messages to authenticated;
create policy "workspace members read chat" on public.workspace_messages for select to authenticated
  using (private.is_member(workspace_id));
create policy "editors send their own messages" on public.workspace_messages for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_edit(workspace_id));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.workspace_messages;
  end if;
end $$;
