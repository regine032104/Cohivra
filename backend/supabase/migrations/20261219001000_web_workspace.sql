alter table public.projects add column if not exists archived_at timestamptz;
create or replace function private.check_project_archive() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.workspace_id is distinct from old.workspace_id then
      raise exception 'Project workspace cannot change';
    end if;
    if new.archived_at is not distinct from old.archived_at then return new; end if;
  elsif new.archived_at is null then return new;
  end if;
  if private.role_in(new.workspace_id) is distinct from 'owner' then
    raise exception 'Only the workspace owner can archive or restore a project' using errcode = '42501';
  end if;
  return new;
end $$;
create or replace trigger project_archive_guard before insert or update on public.projects
for each row execute function private.check_project_archive();

alter table public.workspaces add column if not exists web_settings jsonb not null default '{}'::jsonb
  check (jsonb_typeof(web_settings) = 'object' and octet_length(web_settings::text) <= 8192);
grant update (web_settings) on public.workspaces to authenticated;
