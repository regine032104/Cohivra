-- Conditional writes match both task ID and the version observed by the client.
alter table public.tasks add column edit_version integer not null default 1;

create function private.track_task_edit_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.edit_version := case when tg_op = 'INSERT' then 1 else old.edit_version + 1 end;
  return new;
end $$;

create trigger tasks_edit_version before insert or update on public.tasks
  for each row execute function private.track_task_edit_version();
