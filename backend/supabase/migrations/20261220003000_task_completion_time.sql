-- Keep review submission and completion separate. Historical completions are unknown.
alter table public.tasks add column completed_at timestamptz;

create function private.track_task_completion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'done' then
    new.completed_at := null;
  elsif tg_op = 'INSERT' or old.status is distinct from 'done' then
    new.completed_at := statement_timestamp();
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end $$;

create trigger tasks_completion before insert or update on public.tasks
  for each row execute function private.track_task_completion();
