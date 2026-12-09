-- Group Digital Wellbeing: schema, Row Level Security, RPC functions, realtime.
-- Run this whole file once in the Supabase SQL editor.
-- Also: Authentication > Providers > Email > turn OFF "Confirm email".

-- ============================================================ TABLES

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  color text not null default '#6750A4',
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) between 6 and 8),
  status text not null default 'lobby' check (status in ('lobby', 'active', 'finished')),
  period_type text not null check (period_type in ('week', 'month')),
  period_start date not null,
  period_end date not null,
  timezone text not null default 'UTC',
  daily_limit_minutes int check (daily_limit_minutes is null or daily_limit_minutes between 1 and 1440),
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table public.group_apps (
  group_id uuid not null references public.groups(id) on delete cascade,
  package_name text not null check (char_length(package_name) between 3 and 200),
  label text not null,
  primary key (group_id, package_name)
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  tracking_status text not null default 'ok' check (tracking_status in ('ok', 'revoked', 'silent')),
  tracking_status_changed_at timestamptz not null default now(),
  last_heartbeat_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.daily_usage (
  group_id uuid not null,
  user_id uuid not null,
  usage_date date not null,
  package_name text not null,
  seconds int not null check (seconds between 0 and 86400),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id, usage_date, package_name),
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade
);
create index daily_usage_group_date_idx on public.daily_usage (group_id, usage_date);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_group_created_idx on public.messages (group_id, created_at desc);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  type text not null check (type in ('joined', 'left', 'started', 'permission_revoked',
    'permission_restored', 'tracking_silent', 'streak_broken', 'finished')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index events_group_created_idx on public.events (group_id, created_at desc);
-- Idempotency for events generated lazily by get_leaderboard.
create unique index events_streak_broken_uniq on public.events (group_id, user_id, (payload ->> 'day'))
  where type = 'streak_broken';
create unique index events_finished_uniq on public.events (group_id) where type = 'finished';

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger daily_usage_touch before insert or update on public.daily_usage
  for each row execute function public.touch_updated_at();

-- New auth user -> profile row (display name and color travel in user metadata).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, color)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)), 40),
    coalesce(nullif(new.raw_user_meta_data ->> 'color', ''), '#6750A4')
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================ HELPERS (used by policies)

create or replace function public.is_member(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = p_group and user_id = auth.uid())
$$;

create or replace function public.shares_group_with(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members a join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = p_user)
$$;

-- Server-side sanity check for usage writes: active group, inside the period, not in the
-- future (group timezone) and for a tracked package.
create or replace function public.usage_write_ok(p_group uuid, p_date date, p_pkg text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from groups g
    where g.id = p_group and g.status = 'active'
      and p_date between g.period_start and g.period_end
      and p_date <= (now() at time zone g.timezone)::date
      and exists (select 1 from group_apps a where a.group_id = g.id and a.package_name = p_pkg))
$$;

-- ============================================================ RLS

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_apps enable row level security;
alter table public.group_members enable row level security;
alter table public.daily_usage enable row level security;
alter table public.messages enable row level security;
alter table public.events enable row level security;

-- profiles: myself, or people I share a group with
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_group_with(id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- groups: members read; owner edits only while in lobby; owner may delete.
-- (Creating goes through create_group, joining through join_group.)
create policy groups_select on public.groups for select to authenticated
  using (public.is_member(id));
create policy groups_update_owner on public.groups for update to authenticated
  using (owner_id = auth.uid() and status = 'lobby')
  with check (owner_id = auth.uid() and status = 'lobby');
create policy groups_delete_owner on public.groups for delete to authenticated
  using (owner_id = auth.uid());

create policy group_apps_select on public.group_apps for select to authenticated
  using (public.is_member(group_id));

-- group_members: read only; every change goes through RPC functions.
create policy group_members_select on public.group_members for select to authenticated
  using (public.is_member(group_id));

-- daily_usage: members read the group; write only my own rows, with sanity checks.
create policy daily_usage_select on public.daily_usage for select to authenticated
  using (public.is_member(group_id));
create policy daily_usage_insert on public.daily_usage for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(group_id)
    and seconds between 0 and 86400
    and public.usage_write_ok(group_id, usage_date, package_name));
create policy daily_usage_update on public.daily_usage for update to authenticated
  using (user_id = auth.uid() and public.is_member(group_id))
  with check (user_id = auth.uid() and public.is_member(group_id)
    and seconds between 0 and 86400
    and public.usage_write_ok(group_id, usage_date, package_name));

create policy messages_select on public.messages for select to authenticated
  using (public.is_member(group_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(group_id));

create policy events_select on public.events for select to authenticated
  using (public.is_member(group_id));
create policy events_insert on public.events for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(group_id)
    and type in ('permission_revoked', 'permission_restored'));

-- ============================================================ RPC FUNCTIONS

-- create_group(config): { name, period_type, period_start, timezone, daily_limit_minutes,
--                         apps: [{ package_name, label }] }
create or replace function public.create_group(p_config jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_type text := p_config ->> 'period_type';
  v_start date := (p_config ->> 'period_start')::date;
  v_end date;
  v_tz text := coalesce(nullif(p_config ->> 'timezone', ''), 'UTC');
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_idx int[] := array[0, 1, 2, 3, 4, 5, 9];
  v_raw bytea;
  v_app jsonb;
  i int;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if jsonb_array_length(coalesce(p_config -> 'apps', '[]'::jsonb)) = 0 then
    raise exception 'at least one tracked app is required';
  end if;
  perform now() at time zone v_tz;  -- raises on an invalid timezone
  v_end := case v_type
    when 'week' then v_start + 6
    when 'month' then (v_start + interval '1 month')::date - 1
    else null end;
  if v_end is null then raise exception 'invalid period_type'; end if;

  loop
    v_raw := uuid_send(gen_random_uuid());
    v_code := '';
    for i in 1..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_raw, v_idx[i]) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from groups where invite_code = v_code);
  end loop;

  insert into groups (name, owner_id, invite_code, period_type, period_start, period_end, timezone, daily_limit_minutes)
  values (trim(p_config ->> 'name'), v_uid, v_code, v_type, v_start, v_end, v_tz,
          nullif(p_config ->> 'daily_limit_minutes', '')::int)
  returning id into v_id;

  for v_app in select * from jsonb_array_elements(p_config -> 'apps') loop
    insert into group_apps (group_id, package_name, label)
    values (v_id, trim(v_app ->> 'package_name'), coalesce(nullif(v_app ->> 'label', ''), v_app ->> 'package_name'))
    on conflict do nothing;
  end loop;

  insert into group_members (group_id, user_id, role) values (v_id, v_uid, 'owner');
  insert into events (group_id, user_id, type) values (v_id, v_uid, 'joined');
  return v_id;
end $$;

create or replace function public.join_group(p_invite_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  g groups%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into g from groups where invite_code = upper(trim(p_invite_code));
  if not found then raise exception 'invalid invite code'; end if;
  if exists (select 1 from group_members where group_id = g.id and user_id = v_uid) then
    return g.id;
  end if;
  if g.status <> 'lobby' then raise exception 'this group has already started'; end if;
  insert into group_members (group_id, user_id) values (g.id, v_uid);
  insert into events (group_id, user_id, type) values (g.id, v_uid, 'joined');
  return g.id;
end $$;

create or replace function public.start_group(p_group uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  g groups%rowtype;
  v_today date;
begin
  select * into g from groups where id = p_group for update;
  if not found or g.owner_id <> auth.uid() then raise exception 'only the owner can start the group'; end if;
  if g.status <> 'lobby' then raise exception 'group already started'; end if;
  v_today := (now() at time zone g.timezone)::date;
  -- If the planned start date already passed, the period begins today.
  if g.period_start < v_today then
    update groups set
      period_start = v_today,
      period_end = case g.period_type when 'week' then v_today + 6
                                      else (v_today + interval '1 month')::date - 1 end
    where id = p_group;
  end if;
  update groups set status = 'active' where id = p_group;
  update group_members set last_heartbeat_at = now() where group_id = p_group;
  insert into events (group_id, user_id, type) values (p_group, auth.uid(), 'started');
  return p_group;
end $$;

create or replace function public.leave_group(p_group uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_role text;
begin
  select role into v_role from group_members where group_id = p_group and user_id = auth.uid();
  if not found then raise exception 'not a member'; end if;
  if v_role = 'owner' then raise exception 'the owner cannot leave; delete the group instead'; end if;
  insert into events (group_id, user_id, type) values (p_group, auth.uid(), 'left');
  delete from group_members where group_id = p_group and user_id = auth.uid();
  return true;
end $$;

-- Called by the phone on every sync (heartbeat) and when permission state changes.
-- Returns true when the status changed (so the phone can show a local notification).
create or replace function public.report_tracking(p_group uuid, p_status text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  if p_status not in ('ok', 'revoked') then raise exception 'invalid status'; end if;
  select tracking_status into v_old from group_members
    where group_id = p_group and user_id = auth.uid() for update;
  if not found then raise exception 'not a member'; end if;
  update group_members set last_heartbeat_at = now() where group_id = p_group and user_id = auth.uid();
  if v_old = p_status then return false; end if;
  update group_members set tracking_status = p_status, tracking_status_changed_at = now()
    where group_id = p_group and user_id = auth.uid();
  insert into events (group_id, user_id, type)
  values (p_group, auth.uid(), case when p_status = 'ok' then 'permission_restored' else 'permission_revoked' end);
  return true;
end $$;

-- Marks members silent when no heartbeat arrived for 12 hours while the group is active.
-- Called lazily from get_leaderboard. (Optional: schedule it with pg_cron as well.)
create or replace function public.refresh_silent(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  with s as (
    update group_members m set tracking_status = 'silent', tracking_status_changed_at = now()
    where m.group_id = p_group and m.tracking_status = 'ok'
      and m.last_heartbeat_at < now() - interval '12 hours'
      and exists (select 1 from groups g where g.id = p_group and g.status = 'active')
    returning m.user_id)
  insert into events (group_id, user_id, type)
  select p_group, user_id, 'tracking_silent' from s;
end $$;

-- Leaderboard + streaks. Streak logic lives here so every client agrees.
-- A day is clean when: data exists, total <= daily limit, and tracking was never
-- revoked/silent on that day. Without a daily limit, streaks are 0 (UI hides them).
create or replace function public.get_leaderboard(p_group uuid)
returns table (
  user_id uuid, display_name text, color text, role text,
  total_seconds bigint, today_seconds bigint,
  current_streak int, best_streak int,
  tracking_status text, rank int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  g groups%rowtype;
  v_today date;
  v_last date;
begin
  if not public.is_member(p_group) then raise exception 'not a member'; end if;
  select * into g from groups where id = p_group;
  v_today := (now() at time zone g.timezone)::date;

  if g.status = 'active' then
    perform public.refresh_silent(p_group);
    if v_today > g.period_end then
      update groups set status = 'finished' where id = p_group;
      insert into events (group_id, user_id, type) values (p_group, null, 'finished')
        on conflict do nothing;
    end if;
  end if;

  v_last := least(v_today - 1, g.period_end);

  -- Lazily post "streak_broken" for members whose streak ended yesterday.
  if g.status <> 'lobby' and g.daily_limit_minutes is not null and v_last >= g.period_start + 1 then
    insert into events (group_id, user_id, type, payload)
    select p_group, m.user_id, 'streak_broken', jsonb_build_object('day', v_last)
    from group_members m
    where m.group_id = p_group
      and public.day_is_clean(p_group, m.user_id, v_last - 1)
      and not public.day_is_clean(p_group, m.user_id, v_last)
    on conflict do nothing;
  end if;

  return query
  with days as (
    select d::date as day from generate_series(g.period_start::timestamp, v_last::timestamp, interval '1 day') d
  ),
  mem as (
    select gm.user_id from group_members gm where gm.group_id = p_group
  ),
  usage_day as (
    select du.user_id, du.usage_date as day, sum(du.seconds) as secs
    from daily_usage du
    where du.group_id = p_group and du.usage_date between g.period_start and g.period_end
    group by du.user_id, du.usage_date
  ),
  bad as (
    select e.user_id, (generate_series(
        (e.created_at at time zone g.timezone)::date::timestamp,
        (coalesce((select min(r.created_at) from events r
                   where r.group_id = e.group_id and r.user_id = e.user_id
                     and r.type = 'permission_restored' and r.created_at > e.created_at), now())
           at time zone g.timezone)::date::timestamp,
        interval '1 day'))::date as day
    from events e
    where e.group_id = p_group and e.type in ('permission_revoked', 'tracking_silent')
  ),
  grid as (
    select m.user_id, d.day,
      (g.daily_limit_minutes is not null
       and u.secs is not null
       and u.secs <= g.daily_limit_minutes * 60
       and not exists (select 1 from bad b where b.user_id = m.user_id and b.day = d.day)) as clean
    from mem m cross join days d
    left join usage_day u on u.user_id = m.user_id and u.day = d.day
  ),
  cur as (
    select gr.user_id,
      greatest(coalesce(v_last - max(gr.day) filter (where not gr.clean), v_last - g.period_start + 1), 0) as streak
    from grid gr group by gr.user_id
  ),
  runs as (
    select x.user_id, count(*) as len
    from (select gr.user_id, gr.day,
            gr.day - (row_number() over (partition by gr.user_id order by gr.day))::int as grp
          from grid gr where gr.clean) x
    group by x.user_id, x.grp
  ),
  best as (select r.user_id, max(r.len) as len from runs r group by r.user_id),
  tot as (select u.user_id, sum(u.secs) as secs from usage_day u group by u.user_id),
  tod as (
    select du.user_id, sum(du.seconds) as secs from daily_usage du
    where du.group_id = p_group and du.usage_date = v_today group by du.user_id
  ),
  scored as (
    select gm.user_id, p.display_name, p.color, gm.role,
      coalesce(t.secs, 0)::bigint as total_seconds,
      coalesce(td.secs, 0)::bigint as today_seconds,
      case when g.daily_limit_minutes is null then 0 else coalesce(c.streak, 0)::int end as current_streak,
      case when g.daily_limit_minutes is null then 0 else coalesce(b.len, 0)::int end as best_streak,
      gm.tracking_status
    from group_members gm
    join profiles p on p.id = gm.user_id
    left join tot t on t.user_id = gm.user_id
    left join tod td on td.user_id = gm.user_id
    left join cur c on c.user_id = gm.user_id
    left join best b on b.user_id = gm.user_id
    where gm.group_id = p_group
  )
  select s.user_id, s.display_name, s.color, s.role, s.total_seconds, s.today_seconds,
         s.current_streak, s.best_streak, s.tracking_status,
         (rank() over (order by s.total_seconds asc))::int as rank
  from scored s
  order by 10, s.display_name;
end $$;

-- Is this a clean day for this member? (same rule as the leaderboard grid)
create or replace function public.day_is_clean(p_group uuid, p_user uuid, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select g.daily_limit_minutes is not null
    and coalesce((select sum(du.seconds) from daily_usage du
                  where du.group_id = p_group and du.user_id = p_user and du.usage_date = p_day), null)
        <= g.daily_limit_minutes * 60
    and exists (select 1 from daily_usage du
                where du.group_id = p_group and du.user_id = p_user and du.usage_date = p_day)
    and not exists (
      select 1 from events e
      where e.group_id = p_group and e.user_id = p_user and e.type in ('permission_revoked', 'tracking_silent')
        and (e.created_at at time zone g.timezone)::date <= p_day
        and (coalesce((select min(r.created_at) from events r
                       where r.group_id = e.group_id and r.user_id = e.user_id
                         and r.type = 'permission_restored' and r.created_at > e.created_at), now())
             at time zone g.timezone)::date >= p_day)
  from groups g where g.id = p_group
$$;

create or replace function public.get_member_breakdown(p_group uuid, p_user uuid)
returns table (package_name text, label text, seconds bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_member(p_group) then raise exception 'not a member'; end if;
  return query
  select a.package_name, a.label, coalesce(sum(du.seconds), 0)::bigint
  from group_apps a
  join groups g on g.id = a.group_id
  left join daily_usage du on du.group_id = a.group_id and du.user_id = p_user
    and du.package_name = a.package_name and du.usage_date between g.period_start and g.period_end
  where a.group_id = p_group
  group by a.package_name, a.label
  order by 3 desc, 2;
end $$;

-- Removes the caller's account; FK cascades remove their rows (and groups they own).
create or replace function public.delete_account() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
  return true;
end $$;

-- ============================================================ GRANTS

revoke all on function
  public.is_member(uuid), public.shares_group_with(uuid), public.usage_write_ok(uuid, date, text),
  public.create_group(jsonb), public.join_group(text), public.start_group(uuid), public.leave_group(uuid),
  public.report_tracking(uuid, text), public.refresh_silent(uuid), public.get_leaderboard(uuid),
  public.day_is_clean(uuid, uuid, date), public.get_member_breakdown(uuid, uuid), public.delete_account()
from public, anon;

grant execute on function
  public.is_member(uuid), public.shares_group_with(uuid), public.usage_write_ok(uuid, date, text),
  public.create_group(jsonb), public.join_group(text), public.start_group(uuid), public.leave_group(uuid),
  public.report_tracking(uuid, text), public.get_leaderboard(uuid),
  public.get_member_breakdown(uuid, uuid), public.delete_account()
to authenticated;
-- Supabase default privileges grant EXECUTE to authenticated directly, so internal helpers
-- must be revoked from it explicitly: they are only called from other security definer functions.
revoke execute on function public.refresh_silent(uuid), public.day_is_clean(uuid, uuid, date),
  public.handle_new_user(), public.touch_updated_at() from authenticated;

-- ============================================================ REALTIME

alter publication supabase_realtime add table
  public.groups, public.group_members, public.daily_usage, public.messages, public.events;

-- ============================================================ OPTIONAL: pg_cron for silent detection
-- get_leaderboard already does this lazily. To also run it on a schedule:
--   create extension if not exists pg_cron;
--   select cron.schedule('mark-silent', '*/30 * * * *',
--     $$select public.refresh_silent(id) from public.groups where status = 'active'$$);
