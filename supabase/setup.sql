-- My Happy Home: shared-family database foundation
-- Run this entire file once in the Supabase SQL Editor.
-- Uses Supabase Auth + Row Level Security. Never put a service_role/secret key in the app.

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My Happy Home',
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists public.home_tasks (
  id text not null,
  household_id uuid not null references public.households(id) on delete cascade,
  room text not null,
  icon text not null default '🏡',
  period text not null check (period in ('daily', 'weekly', 'monthly')),
  name text not null,
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (household_id, id)
);

create table if not exists public.task_completions (
  household_id uuid not null references public.households(id) on delete cascade,
  task_id text not null,
  period_key text not null,
  completed boolean not null default true,
  updated_by uuid not null default auth.uid() references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (household_id, task_id, period_key),
  foreign key (household_id, task_id) references public.home_tasks(household_id, id) on delete cascade
);

create table if not exists public.kid_completions (
  household_id uuid not null references public.households(id) on delete cascade,
  period_key text not null,
  child_id text not null check (child_id in ('layla', 'nj')),
  chore_index integer not null check (chore_index >= 0),
  completed boolean not null default true,
  updated_by uuid not null default auth.uid() references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (household_id, period_key, child_id, chore_index)
);

create index if not exists household_members_user_id_idx on public.household_members(user_id);
create index if not exists home_tasks_household_period_idx on public.home_tasks(household_id, period);
create index if not exists task_completions_household_period_idx on public.task_completions(household_id, period_key);

create or replace function public.is_household_member(target_household uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.household_members
    where household_id = target_household and user_id = auth.uid()
  );
$$;

revoke all on function public.is_household_member(uuid) from public;
grant execute on function public.is_household_member(uuid) to authenticated;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.home_tasks enable row level security;
alter table public.task_completions enable row level security;
alter table public.kid_completions enable row level security;

drop policy if exists "Members can view their households" on public.households;
create policy "Members can view their households" on public.households
for select to authenticated using (public.is_household_member(id));

drop policy if exists "Members can view household membership" on public.household_members;
create policy "Members can view household membership" on public.household_members
for select to authenticated using (public.is_household_member(household_id));

drop policy if exists "Members can view household tasks" on public.home_tasks;
create policy "Members can view household tasks" on public.home_tasks
for select to authenticated using (public.is_household_member(household_id));
drop policy if exists "Members can add household tasks" on public.home_tasks;
create policy "Members can add household tasks" on public.home_tasks
for insert to authenticated with check (public.is_household_member(household_id));
drop policy if exists "Members can update household tasks" on public.home_tasks;
create policy "Members can update household tasks" on public.home_tasks
for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists "Members can delete household tasks" on public.home_tasks;
create policy "Members can delete household tasks" on public.home_tasks
for delete to authenticated using (public.is_household_member(household_id));

drop policy if exists "Members can view task completions" on public.task_completions;
create policy "Members can view task completions" on public.task_completions
for select to authenticated using (public.is_household_member(household_id));
drop policy if exists "Members can add task completions" on public.task_completions;
create policy "Members can add task completions" on public.task_completions
for insert to authenticated with check (public.is_household_member(household_id) and updated_by = auth.uid());
drop policy if exists "Members can update task completions" on public.task_completions;
create policy "Members can update task completions" on public.task_completions
for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id) and updated_by = auth.uid());
drop policy if exists "Members can delete task completions" on public.task_completions;
create policy "Members can delete task completions" on public.task_completions
for delete to authenticated using (public.is_household_member(household_id));

drop policy if exists "Members can view kid completions" on public.kid_completions;
create policy "Members can view kid completions" on public.kid_completions
for select to authenticated using (public.is_household_member(household_id));
drop policy if exists "Members can add kid completions" on public.kid_completions;
create policy "Members can add kid completions" on public.kid_completions
for insert to authenticated with check (public.is_household_member(household_id) and updated_by = auth.uid());
drop policy if exists "Members can update kid completions" on public.kid_completions;
create policy "Members can update kid completions" on public.kid_completions
for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id) and updated_by = auth.uid());
drop policy if exists "Members can delete kid completions" on public.kid_completions;
create policy "Members can delete kid completions" on public.kid_completions
for delete to authenticated using (public.is_household_member(household_id));

-- Create the first household for the signed-in user.
create or replace function public.create_household(household_name text default 'My Happy Home')
returns table (household_id uuid, invite_code text)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  new_id uuid;
  new_code text;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to create a household.';
  end if;
  insert into public.households(name) values (coalesce(nullif(trim(household_name), ''), 'My Happy Home'))
  returning id, households.invite_code into new_id, new_code;
  insert into public.household_members(household_id, user_id, role)
  values (new_id, auth.uid(), 'owner');
  return query select new_id, new_code;
end;
$$;

-- Join an existing household using its private invite code.
create or replace function public.join_household(code text)
returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  target_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to join a household.';
  end if;
  select id into target_id from public.households
  where invite_code = upper(trim(code));
  if target_id is null then
    raise exception 'That invite code was not found. Check it and try again.';
  end if;
  insert into public.household_members(household_id, user_id, role)
  values (target_id, auth.uid(), 'member')
  on conflict (household_id, user_id) do nothing;
  return target_id;
end;
$$;

revoke all on function public.create_household(text) from public;
revoke all on function public.join_household(text) from public;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;

-- Keep invite codes private: household members can see them through a future
-- authenticated app flow, but they are not exposed to anonymous visitors.

-- Explicit API privileges for signed-in family members.
-- Row Level Security policies above remain the actual access boundary.
grant usage on schema public to authenticated;
grant select on public.households to authenticated;
grant select on public.household_members to authenticated;
grant select, insert, update, delete on public.home_tasks to authenticated;
grant select, insert, update, delete on public.task_completions to authenticated;
grant select, insert, update, delete on public.kid_completions to authenticated;


-- Allow signed-in household members to retrieve only their own household's invite code.
create or replace function public.get_household_invite_code(target_household uuid)
returns text
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  result_code text;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;
  if not exists (
    select 1 from public.household_members
    where household_id = target_household and user_id = auth.uid()
  ) then
    raise exception 'You are not a member of this household.';
  end if;
  select invite_code into result_code
  from public.households
  where id = target_household;
  if result_code is null then
    raise exception 'Household invite code was not found.';
  end if;
  return result_code;
end;
$$;

revoke all on function public.get_household_invite_code(uuid) from public;
grant execute on function public.get_household_invite_code(uuid) to authenticated;
