-- Existing completed tickets keep their original status and unknown retest history.
alter table public.tasks
  add column blocked_reason text check (length(blocked_reason) <= 500),
  add column severity text check (severity in ('Critical', 'Major', 'Minor', 'Cosmetic')),
  add column retested_at timestamptz,
  add column retested_by uuid;

create function private.track_task_quality() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.blocked_reason := case when new.status <> 'done' then nullif(btrim(new.blocked_reason), '') end;
  if new.type <> 'bug' then new.severity := null; end if;
  if new.status <> 'done' or new.type <> 'bug' then
    new.retested_at := null;
    new.retested_by := null;
  elsif tg_op = 'UPDATE' and old.status = 'done' and old.type = 'bug' then
    new.retested_at := old.retested_at;
    new.retested_by := old.retested_by;
  elsif new.priority in ('high','urgent') or new.severity in ('Critical','Major') then
    if new.retested_at is null or auth.uid() is null then
      raise exception 'Confirm a successful retest before closing this ticket.';
    end if;
    new.retested_at := statement_timestamp();
    new.retested_by := auth.uid();
  else
    new.retested_at := null;
    new.retested_by := null;
  end if;
  return new;
end $$;

create trigger tasks_quality before insert or update on public.tasks
  for each row execute function private.track_task_quality();
