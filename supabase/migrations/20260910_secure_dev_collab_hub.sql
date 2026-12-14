-- DevCollabHub secure production schema.
-- Run this migration in a new Supabase project before starting the app.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  title text not null default 'Developer' check (char_length(title) between 1 and 120),
  location text not null default '' check (char_length(location) <= 120),
  github text not null default '' check (char_length(github) <= 80),
  experience text not null default 'Mid-level' check (experience in ('Student', 'Junior', 'Mid-level', 'Senior')),
  bio text not null default '' check (char_length(bio) <= 2000),
  skills text[] not null default '{}',
  looking_for text[] not null default '{}',
  availability text not null default 'Flexible' check (char_length(availability) <= 60),
  status text not null default 'Available to Collab' check (char_length(status) <= 80),
  featured_projects jsonb not null default '[]'::jsonb,
  initials text not null default '' check (char_length(initials) <= 4),
  color text not null default '#00e855' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  avatar text,
  avatar_custom boolean not null default false,
  projects_count integer not null default 0 check (projects_count >= 0),
  profile_complete boolean not null default false,
  website text not null default '' check (char_length(website) <= 500),
  linkedin text not null default '' check (char_length(linkedin) <= 500),
  encryption_public_key jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  description text not null check (char_length(description) between 1 and 5000),
  stack text[] not null default '{}',
  roles_needed text[] not null default '{}',
  type text not null default 'project' check (type in ('hackathon', 'startup', 'open-source', 'learning', 'project')),
  capacity integer not null default 4 check (capacity between 1 and 100),
  github text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_applications (
  project_id uuid not null references public.projects(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (project_id, applicant_id)
);

create table if not exists public.swipes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  direction text not null check (direction in ('left', 'right', 'super')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, target_id),
  check (user_id <> target_id)
);

create table if not exists public.matches (
  user_id uuid not null references public.profiles(id) on delete cascade,
  matched_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, matched_user_id),
  check (user_id <> matched_user_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  from_user_id uuid references public.profiles(id) on delete cascade,
  type text not null default 'system' check (char_length(type) <= 60),
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 1000),
  avatar text not null default '',
  link text not null default '' check (char_length(link) <= 500),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references public.profiles(id) on delete cascade,
  to_user_id uuid not null references public.profiles(id) on delete cascade,
  ciphertext text not null,
  iv text not null,
  encryption_version integer not null default 2 check (encryption_version = 2),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_user_id <> to_user_id)
);

create table if not exists public.bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, project_id)
);

create index if not exists projects_owner_id_idx on public.projects(owner_id);
create index if not exists project_applications_applicant_id_idx on public.project_applications(applicant_id);
create index if not exists swipes_target_id_idx on public.swipes(target_id);
create index if not exists matches_matched_user_id_idx on public.matches(matched_user_id);
create index if not exists notifications_target_user_id_created_at_idx on public.notifications(target_user_id, created_at desc);
create index if not exists messages_from_to_created_at_idx on public.messages(from_user_id, to_user_id, created_at);
create index if not exists messages_to_from_created_at_idx on public.messages(to_user_id, from_user_id, created_at);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at before update on public.projects
for each row execute function public.set_updated_at();

drop trigger if exists project_applications_set_updated_at on public.project_applications;
create trigger project_applications_set_updated_at before update on public.project_applications
for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    id, name, title, location, github, experience, initials, color
  )
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), 'Developer'),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'title'), ''), 'Developer'),
    coalesce(new.raw_user_meta_data ->> 'location', ''),
    coalesce(new.raw_user_meta_data ->> 'github', ''),
    case
      when new.raw_user_meta_data ->> 'experience' in ('Student', 'Junior', 'Mid-level', 'Senior')
        then new.raw_user_meta_data ->> 'experience'
      else 'Mid-level'
    end,
    coalesce(new.raw_user_meta_data ->> 'initials', ''),
    case
      when coalesce(new.raw_user_meta_data ->> 'color', '') ~ '^#[0-9A-Fa-f]{6}$'
        then new.raw_user_meta_data ->> 'color'
      else '#00e855'
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.create_profile_for_new_user();

-- The match decision is made transactionally inside Postgres. Clients cannot
-- read another user's swipes or insert matches directly.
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
    insert into public.notifications (target_user_id, from_user_id, type, title, body, link)
    values
      (target_id, actor_id, 'match', 'It is a match!', coalesce(actor_name, 'A developer') || ' wants to collaborate with you.', 'chat:' || actor_id::text),
      (actor_id, target_id, 'match', 'It is a match!', 'You and ' || coalesce(target_name, 'a developer') || ' are now connected.', 'chat:' || target_id::text);
  else
    delete from public.matches
    where (user_id = actor_id and matched_user_id = target_id)
       or (user_id = target_id and matched_user_id = actor_id);
  end if;

  return is_match;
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
begin
  if actor_id is null then
    raise exception 'Authentication required';
  end if;
  delete from public.swipes where user_id = actor_id and target_id = undo_swipe.target_id;
  delete from public.matches
  where (user_id = actor_id and matched_user_id = undo_swipe.target_id)
     or (user_id = undo_swipe.target_id and matched_user_id = actor_id);
end;
$$;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_applications enable row level security;
alter table public.swipes enable row level security;
alter table public.matches enable row level security;
alter table public.notifications enable row level security;
alter table public.messages enable row level security;
alter table public.bookmarks enable row level security;

-- Revoke default API privileges before granting the smallest required surface.
revoke all on table public.profiles, public.projects, public.project_applications,
  public.swipes, public.matches, public.notifications, public.messages, public.bookmarks
  from anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, delete on public.project_applications to authenticated;
grant update (status) on public.project_applications to authenticated;
grant select on public.swipes to authenticated;
grant select on public.matches to authenticated;
grant select, insert on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant select, insert, delete on public.bookmarks to authenticated;
grant execute on function public.record_swipe(uuid, text) to authenticated;
grant execute on function public.undo_swipe(uuid) to authenticated;

create policy "authenticated users can read public developer profiles"
on public.profiles for select to authenticated using (true);
create policy "users create only their own profile"
on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "users update only their own profile"
on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "authenticated users can read projects"
on public.projects for select to authenticated using (true);
create policy "users create their own projects"
on public.projects for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "owners update their projects"
on public.projects for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "owners delete their projects"
on public.projects for delete to authenticated using ((select auth.uid()) = owner_id);

create policy "applicants and project owners can read applications"
on public.project_applications for select to authenticated
using (
  (select auth.uid()) = applicant_id
  or exists (select 1 from public.projects where projects.id = project_id and projects.owner_id = (select auth.uid()))
);
create policy "users submit only their own applications"
on public.project_applications for insert to authenticated
with check (
  (select auth.uid()) = applicant_id
  and exists (select 1 from public.projects where projects.id = project_id and projects.owner_id <> (select auth.uid()))
);
create policy "project owners review applications"
on public.project_applications for update to authenticated
using (exists (select 1 from public.projects where projects.id = project_id and projects.owner_id = (select auth.uid())))
with check (exists (select 1 from public.projects where projects.id = project_id and projects.owner_id = (select auth.uid())));
create policy "applicants can withdraw their own applications"
on public.project_applications for delete to authenticated using ((select auth.uid()) = applicant_id);

create policy "users can read only their own swipes"
on public.swipes for select to authenticated using ((select auth.uid()) = user_id);
create policy "users can read only their own matches"
on public.matches for select to authenticated using ((select auth.uid()) = user_id);

create policy "users read their own notifications"
on public.notifications for select to authenticated using ((select auth.uid()) = target_user_id);
create policy "users can send notifications as themselves"
on public.notifications for insert to authenticated with check ((select auth.uid()) = from_user_id);
create policy "users mark only their own notifications read"
on public.notifications for update to authenticated using ((select auth.uid()) = target_user_id) with check ((select auth.uid()) = target_user_id);

create policy "participants read encrypted messages"
on public.messages for select to authenticated
using ((select auth.uid()) = from_user_id or (select auth.uid()) = to_user_id);
create policy "users send only from their own account"
on public.messages for insert to authenticated
with check ((select auth.uid()) = from_user_id and from_user_id <> to_user_id);
create policy "recipients can mark messages read"
on public.messages for update to authenticated
using ((select auth.uid()) = to_user_id)
with check ((select auth.uid()) = to_user_id);

create policy "users manage only their own bookmarks"
on public.bookmarks for select to authenticated using ((select auth.uid()) = user_id);
create policy "users create only their own bookmarks"
on public.bookmarks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "users remove only their own bookmarks"
on public.bookmarks for delete to authenticated using ((select auth.uid()) = user_id);
