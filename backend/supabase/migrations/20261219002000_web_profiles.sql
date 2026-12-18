-- A small, private thumbnail travels with the existing RLS-filtered workspace snapshot.
alter table public.workspaces add column if not exists web_avatar text
  check (octet_length(web_avatar) <= 24576 and web_avatar ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$');
alter table public.workspace_members add column if not exists web_avatar text
  check (octet_length(web_avatar) <= 24576 and web_avatar ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$');

-- Keep the existing role and email grants unchanged. A null target_user selects the team picture.
create or replace function public.save_web_profile(
  target_workspace uuid, target_user uuid, new_name text, new_position text,
  change_photo boolean, new_photo text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_role text := private.role_in(target_workspace);
begin
  if actor is null or actor_role is null then
    raise exception 'Workspace unavailable' using errcode = '42501';
  end if;
  if target_user = actor then
    if nullif(trim(new_name), '') is null then raise exception 'Enter your name'; end if;
    update public.workspace_members
      set display_name = trim(new_name), position = nullif(trim(new_position), ''),
          web_avatar = case when change_photo then new_photo else web_avatar end
      where workspace_id = target_workspace and user_id = actor;
  elsif actor_role in ('owner','admin') and change_photo and new_name is null and new_position is null then
    if target_user is null then
      update public.workspaces set web_avatar = new_photo where id = target_workspace;
    else
      update public.workspace_members set web_avatar = new_photo
        where workspace_id = target_workspace and user_id = target_user
          and (actor_role = 'owner' or role in ('member','viewer'));
    end if;
  else
    raise exception 'Cannot edit this profile' using errcode = '42501';
  end if;
  if not found then raise exception 'Profile unavailable' using errcode = '42501'; end if;
end $$;
revoke execute on function public.save_web_profile(uuid,uuid,text,text,boolean,text) from public, anon;
grant execute on function public.save_web_profile(uuid,uuid,text,text,boolean,text) to authenticated;
