-- Web / browser-extension support on top of 0001_init.sql.
-- Run this AFTER 0001_init.sql (same Supabase project as the Android app is fine).
--
-- Android groups track package names (com.instagram.android); web groups track domains
-- (instagram.com). The two can't be compared, so every group gets a `platform` and each
-- client only shows its own. Nothing in 0001 changes: existing groups default to 'android'.

alter table public.groups
  add column if not exists platform text not null default 'android'
  check (platform in ('android', 'web'));

-- Same as create_group, but marks the group as a web group. The `apps` entries use
-- domains as package_name, e.g. { "package_name": "instagram.com", "label": "Instagram" }.
create or replace function public.create_web_group(p_config jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.create_group(p_config);
  update public.groups set platform = 'web' where id = v_id;
  return v_id;
end $$;

revoke all on function public.create_web_group(jsonb) from public, anon;
grant execute on function public.create_web_group(jsonb) to authenticated;
