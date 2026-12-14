-- Connection requests: a right swipe now sends a request that the other
-- developer can accept or decline. Run this file once in the Supabase SQL
-- editor, after 20260910_secure_dev_collab_hub.sql.

create or replace function public.record_swipe(target_id uuid, swipe_direction text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  is_match boolean := false;
  actor_name text;
  target_name text;
begin
  if actor_id is null then
    raise exception 'Authentication required';
  end if;
  if target_id is null or target_id = actor_id then
    raise exception 'Invalid swipe target';
  end if;
  if swipe_direction not in ('left', 'right', 'super') then
    raise exception 'Invalid swipe direction';
  end if;
  if not exists (select 1 from public.profiles where id = target_id) then
    raise exception 'Swipe target does not exist';
  end if;

  insert into public.swipes (user_id, target_id, direction)
  values (actor_id, target_id, swipe_direction)
  on conflict (user_id, target_id)
  do update set direction = excluded.direction, updated_at = now();

  if swipe_direction in ('right', 'super') and exists (
    select 1 from public.swipes
    where user_id = target_id
      and target_id = actor_id
      and direction in ('right', 'super')
  ) then
    is_match := true;
    insert into public.matches (user_id, matched_user_id)
    values (actor_id, target_id), (target_id, actor_id)
    on conflict do nothing;

    select name into actor_name from public.profiles where id = actor_id;
    select name into target_name from public.profiles where id = target_id;

    -- The two pending requests are answered by this match.
    update public.notifications set read = true
    where type = 'request'
      and read = false
      and ((target_user_id = actor_id and from_user_id = target_id)
        or (target_user_id = target_id and from_user_id = actor_id));

    insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
    values
      (target_id, actor_id, 'match', 'It is a match!', coalesce(actor_name, 'A developer') || ' wants to collaborate with you.', 'chat:' || actor_id::text),
      (actor_id, target_id, 'match', 'It is a match!', 'You and ' || coalesce(target_name, 'a developer') || ' are now connected.', 'chat:' || target_id::text);
  elsif swipe_direction in ('right', 'super') then
    -- No reverse like yet: send a request the other developer can answer.
    delete from public.matches
    where (user_id = actor_id and matched_user_id = target_id)
       or (user_id = target_id and matched_user_id = actor_id);

    select name into actor_name from public.profiles where id = actor_id;

    if not exists (
      select 1 from public.notifications
      where type = 'request'
        and target_user_id = target_id
        and from_user_id = actor_id
        and read = false
    ) then
      insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
      values (
        target_id, actor_id, 'request',
        'New connection request',
        coalesce(actor_name, 'A developer') || ' wants to connect with you.',
        'request:' || actor_id::text
      );
    end if;
  else
    -- A pass on someone who asked to connect counts as a decline.
    if exists (
      select 1 from public.notifications
      where type = 'request'
        and read = false
        and target_user_id = actor_id
        and from_user_id = target_id
    ) then
      update public.notifications set read = true
      where type = 'request'
        and read = false
        and target_user_id = actor_id
        and from_user_id = target_id;

      select name into actor_name from public.profiles where id = actor_id;
      insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
      values (
        target_id, actor_id, 'declined',
        'Request declined',
        coalesce(actor_name, 'A developer') || ' is not looking to connect right now.',
        ''
      );
    end if;

    delete from public.matches
    where (user_id = actor_id and matched_user_id = target_id)
       or (user_id = target_id and matched_user_id = actor_id);
  end if;

  return is_match;
end;
$$;

-- Accept or decline a request that another developer sent to the caller.
-- The caller's own swipe is stored, so the pair leaves the Discover stack.
create or replace function public.respond_to_request(requester_id uuid, accept boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  actor_name text;
  requester_name text;
begin
  if actor_id is null then
    raise exception 'Authentication required';
  end if;
  if requester_id is null or requester_id = actor_id then
    raise exception 'Invalid request';
  end if;
  if not exists (
    select 1 from public.swipes
    where user_id = requester_id
      and target_id = actor_id
      and direction in ('right', 'super')
  ) then
    raise exception 'This request is no longer available';
  end if;

  select name into actor_name from public.profiles where id = actor_id;
  select name into requester_name from public.profiles where id = requester_id;

  update public.notifications set read = true
  where type = 'request'
    and read = false
    and target_user_id = actor_id
    and from_user_id = requester_id;

  insert into public.swipes (user_id, target_id, direction)
  values (actor_id, requester_id, case when accept then 'right' else 'left' end)
  on conflict (user_id, target_id)
  do update set direction = excluded.direction, updated_at = now();

  if accept then
    insert into public.matches (user_id, matched_user_id)
    values (actor_id, requester_id), (requester_id, actor_id)
    on conflict do nothing;

    insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
    values (
      requester_id, actor_id, 'match',
      'Request accepted!',
      coalesce(actor_name, 'A developer') || ' accepted your connection request. Say hello!',
      'chat:' || actor_id::text
    );
    return true;
  end if;

  delete from public.matches
  where (user_id = actor_id and matched_user_id = requester_id)
     or (user_id = requester_id and matched_user_id = actor_id);

  insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
  values (
    requester_id, actor_id, 'declined',
    'Request declined',
    coalesce(actor_name, 'A developer') || ' is not looking to connect right now.',
    ''
  );
  return false;
end;
$$;

grant execute on function public.record_swipe(uuid, text) to authenticated;
grant execute on function public.respond_to_request(uuid, boolean) to authenticated;
