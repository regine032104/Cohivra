create table public.document_folders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  parent_id uuid,
  name text not null check (btrim(name) not in ('', '.', '..') and strpos(name, '/') = 0 and strpos(name, chr(92)) = 0),
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  check (id <> parent_id),
  foreign key (workspace_id, parent_id) references public.document_folders (workspace_id, id)
);

create unique index document_folders_sibling_name
  on public.document_folders (workspace_id, parent_id, lower(btrim(name))) nulls not distinct;

alter table public.pages
  add column folder_id uuid,
  add foreign key (workspace_id, folder_id) references public.document_folders (workspace_id, id) on delete set null (folder_id);
alter table public.documents
  add column folder_id uuid,
  add foreign key (workspace_id, folder_id) references public.document_folders (workspace_id, id) on delete set null (folder_id);

create index on public.pages (workspace_id, folder_id) where folder_id is not null;
create index on public.documents (workspace_id, folder_id) where folder_id is not null;

alter table public.document_folders enable row level security;
revoke all on public.document_folders from anon, authenticated;
grant select, insert, delete on public.document_folders to authenticated;
grant update (name) on public.document_folders to authenticated;

create policy "members read" on public.document_folders for select to authenticated using (private.is_member(workspace_id));
create policy "editors insert" on public.document_folders for insert to authenticated with check (private.can_edit(workspace_id));
create policy "editors update" on public.document_folders for update to authenticated using (private.can_edit(workspace_id)) with check (private.can_edit(workspace_id));
create policy "editors delete" on public.document_folders for delete to authenticated using (private.can_edit(workspace_id));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.document_folders;
  end if;
end $$;
