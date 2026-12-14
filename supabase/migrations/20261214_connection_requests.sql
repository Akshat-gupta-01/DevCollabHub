-- Connection requests: a right swipe now sends a request that the other
-- developer can accept or decline. Run this file once in the Supabase SQL
-- editor, after 20260910_secure_dev_collab_hub.sql.
--
-- The parameter names below are copied into local variables first. Without
-- that copy, Postgres cannot tell "target_id" (the parameter) from
-- "target_id" (the column of public.swipes) inside a query, and every swipe
-- fails with "column reference target_id is ambiguous".

create or replace function public.record_swipe(target_id uuid, swipe_direction text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  v_target uuid;
  v_direction text;
  is_match boolean := false;
  actor_name text;
  target_name text;
begin
  v_target := target_id;
  v_direction := swipe_direction;

  if actor_id is null then
    raise exception 'Authentication required';
  end if;
  if v_target is null or v_target = actor_id then
    raise exception 'Invalid swipe target';
  end if;
  if v_direction not in ('left', 'right', 'super') then
    raise exception 'Invalid swipe direction';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_target) then
    raise exception 'Swipe target does not exist';
  end if;

  insert into public.swipes (user_id, target_id, direction)
  values (actor_id, v_target, v_direction)
  on conflict on constraint swipes_pkey
  do update set direction = excluded.direction, updated_at = now();

  if v_direction in ('right', 'super') and exists (
    select 1 from public.swipes s
    where s.user_id = v_target
      and s.target_id = actor_id
      and s.direction in ('right', 'super')
  ) then
    is_match := true;
    insert into public.matches (user_id, matched_user_id)
    values (actor_id, v_target), (v_target, actor_id)
    on conflict do nothing;

    select name into actor_name from public.profiles p where p.id = actor_id;
    select name into target_name from public.profiles p where p.id = v_target;

    -- Both pending requests are answered by this match.
    update public.notifications n
    set read = true
    where n.type = 'request'
      and n.read = false
      and ((n.target_user_id = actor_id and n.from_user_id = v_target)
        or (n.target_user_id = v_target and n.from_user_id = actor_id));

    insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
    values
      (v_target, actor_id, 'match', 'It is a match!', coalesce(actor_name, 'A developer') || ' wants to collaborate with you.', 'chat:' || actor_id::text),
      (actor_id, v_target, 'match', 'It is a match!', 'You and ' || coalesce(target_name, 'a developer') || ' are now connected.', 'chat:' || v_target::text);
  elsif v_direction in ('right', 'super') then
    -- No reverse like yet: send a request the other developer can answer.
    delete from public.matches m
    where (m.user_id = actor_id and m.matched_user_id = v_target)
       or (m.user_id = v_target and m.matched_user_id = actor_id);

    select name into actor_name from public.profiles p where p.id = actor_id;

    if not exists (
      select 1 from public.notifications n
      where n.type = 'request'
        and n.target_user_id = v_target
        and n.from_user_id = actor_id
        and n.read = false
    ) then
      insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
      values (
        v_target, actor_id, 'request',
        'New connection request',
        coalesce(actor_name, 'A developer') || ' wants to connect with you.',
        'request:' || actor_id::text
      );
    end if;
  else
    -- A pass on someone who asked to connect counts as a decline.
    if exists (
      select 1 from public.notifications n
      where n.type = 'request'
        and n.read = false
        and n.target_user_id = actor_id
        and n.from_user_id = v_target
    ) then
      update public.notifications n
      set read = true
      where n.type = 'request'
        and n.read = false
        and n.target_user_id = actor_id
        and n.from_user_id = v_target;

      select name into actor_name from public.profiles p where p.id = actor_id;
      insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
      values (
        v_target, actor_id, 'declined',
        'Request declined',
        coalesce(actor_name, 'A developer') || ' is not looking to connect right now.',
        ''
      );
    end if;

    delete from public.matches m
    where (m.user_id = actor_id and m.matched_user_id = v_target)
       or (m.user_id = v_target and m.matched_user_id = actor_id);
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
  v_requester uuid;
  v_accept boolean;
  actor_name text;
begin
  v_requester := requester_id;
  v_accept := accept;

  if actor_id is null then
    raise exception 'Authentication required';
  end if;
  if v_requester is null or v_requester = actor_id then
    raise exception 'Invalid request';
  end if;
  if not exists (
    select 1 from public.swipes s
    where s.user_id = v_requester
      and s.target_id = actor_id
      and s.direction in ('right', 'super')
  ) then
    raise exception 'This request is no longer available';
  end if;
  -- Each request gets one answer. After that, the caller already has a swipe.
  if exists (
    select 1 from public.swipes s
    where s.user_id = actor_id
      and s.target_id = v_requester
  ) then
    raise exception 'This request is no longer available';
  end if;

  select name into actor_name from public.profiles p where p.id = actor_id;

  update public.notifications n
  set read = true
  where n.type = 'request'
    and n.read = false
    and n.target_user_id = actor_id
    and n.from_user_id = v_requester;

  insert into public.swipes (user_id, target_id, direction)
  values (actor_id, v_requester, case when v_accept then 'right' else 'left' end)
  on conflict on constraint swipes_pkey
  do update set direction = excluded.direction, updated_at = now();

  if v_accept then
    insert into public.matches (user_id, matched_user_id)
    values (actor_id, v_requester), (v_requester, actor_id)
    on conflict do nothing;

    insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
    values (
      v_requester, actor_id, 'match',
      'Request accepted!',
      coalesce(actor_name, 'A developer') || ' accepted your connection request. Say hello!',
      'chat:' || actor_id::text
    );
    return true;
  end if;

  delete from public.matches m
  where (m.user_id = actor_id and m.matched_user_id = v_requester)
     or (m.user_id = v_requester and m.matched_user_id = actor_id);

  insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
  values (
    v_requester, actor_id, 'declined',
    'Request declined',
    coalesce(actor_name, 'A developer') || ' is not looking to connect right now.',
    ''
  );
  return false;
end;
$$;

create or replace function public.undo_swipe(target_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  v_target uuid;
begin
  v_target := target_id;

  if actor_id is null then
    raise exception 'Authentication required';
  end if;

  delete from public.swipes s
  where s.user_id = actor_id and s.target_id = v_target;

  delete from public.matches m
  where (m.user_id = actor_id and m.matched_user_id = v_target)
     or (m.user_id = v_target and m.matched_user_id = actor_id);
end;
$$;

grant execute on function public.record_swipe(uuid, text) to authenticated;
grant execute on function public.respond_to_request(uuid, boolean) to authenticated;
grant execute on function public.undo_swipe(uuid) to authenticated;
