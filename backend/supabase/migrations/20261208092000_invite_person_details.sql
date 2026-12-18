-- Keep the invitation details scoped to this workspace.
alter table public.workspace_invites
  add column display_name text check (char_length(display_name) between 1 and 100),
  add column position text check (char_length(position) between 1 and 100);

alter table public.workspace_members
  add column display_name text check (char_length(display_name) between 1 and 100),
  add column position text check (char_length(position) between 1 and 100);

create function public.create_invite_with_details(
  target_workspace uuid, member_email text, member_role text, invitee_name text, invitee_position text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  name_value text := nullif(btrim(invitee_name), '');
  position_value text := nullif(btrim(invitee_position), '');
  invitation jsonb;
begin
  if name_value is null or char_length(name_value) > 100 then
    raise exception 'Enter a name of 1 to 100 characters.';
  end if;
  if char_length(position_value) > 100 then
    raise exception 'Enter a position of 100 characters or fewer.';
  end if;

  invitation := public.create_invite(target_workspace, member_email, member_role);
  update public.workspace_invites
  set display_name = name_value, position = position_value
  where workspace_id = target_workspace and token = (invitation ->> 'token')::uuid;

  return invitation;
end $$;

revoke execute on function public.create_invite_with_details(uuid, text, text, text, text) from public, anon;
grant execute on function public.create_invite_with_details(uuid, text, text, text, text) to authenticated;

create or replace function public.accept_invite(invite_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  inv public.workspace_invites;
  mine text;
  who text;
  person uuid;
begin
  if me is null then raise exception 'sign_in_required'; end if;
  select * into inv from public.workspace_invites where token = invite_token for update;
  if inv.token is null then raise exception 'invite_invalid'; end if;
  select lower(email) into mine from auth.users where id = me and email_confirmed_at is not null;
  if mine is null or mine <> inv.email then raise exception 'invite_wrong_account'; end if;
  if inv.revoked_at is not null then raise exception 'invite_revoked'; end if;
  if inv.accepted_at is not null then
    if inv.accepted_by = me and exists (select 1 from public.workspace_members where workspace_id = inv.workspace_id and user_id = me) then
      return jsonb_build_object('status', 'already_member', 'workspace_id', inv.workspace_id);
    end if;
    raise exception 'invite_used';
  end if;
  if inv.expires_at <= now() then raise exception 'invite_expired'; end if;
  insert into public.workspace_members (workspace_id, user_id, role, display_name, position)
  values (inv.workspace_id, me, inv.role, inv.display_name, inv.position)
  on conflict (workspace_id, user_id) do nothing;
  update public.workspace_invites set accepted_at = now(), accepted_by = me where token = invite_token;
  select full_name into who from public.profiles where id = me;
  for person in select distinct x from (select inv.invited_by as x union select private.managers(inv.workspace_id)) s where x is not null loop
    perform private.notify(inv.workspace_id, person, me, 'invite_accepted', coalesce(who, 'Someone') || ' accepted the invitation',
      coalesce(who, 'Someone') || ' joined as ' || inv.role || '.', null, null, null, '/settings', 'accepted:' || inv.token || ':' || person);
  end loop;
  return jsonb_build_object('status', 'joined', 'workspace_id', inv.workspace_id, 'role', inv.role);
end $$;
