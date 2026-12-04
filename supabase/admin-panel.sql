-- Vibesync private admin panel. Run in the Supabase SQL Editor as project owner.
-- Do not put a service-role key in the admin website.

create table if not exists public.vibesync_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.vibesync_admins enable row level security;
revoke all on public.vibesync_admins from anon, authenticated;

create table if not exists public.site_activity (
  session_id uuid primary key,
  user_id uuid references public.profiles(id) on delete set null,
  page_key text not null default 'chats' check(page_key in ('chats','requests','discover','match','groups','calls','profile','games')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists site_activity_last_seen on public.site_activity(last_seen_at desc);
alter table public.site_activity enable row level security;
revoke all on public.site_activity from anon, authenticated;

create table if not exists public.site_activity_events (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  user_id uuid references public.profiles(id) on delete set null,
  page_key text not null check(page_key in ('chats','requests','discover','match','groups','calls','profile','games')),
  seen_at timestamptz not null default now()
);
create index if not exists site_activity_events_seen on public.site_activity_events(seen_at desc);
alter table public.site_activity_events enable row level security;
revoke all on public.site_activity_events from anon, authenticated;

create table if not exists public.admin_settings (
  setting_key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.admin_settings enable row level security;
revoke all on public.admin_settings from anon, authenticated;
insert into public.admin_settings(setting_key,value)
values('maintenance','{"enabled":false,"message":"Vibesync is taking a short maintenance break. Please check back soon."}'::jsonb)
on conflict(setting_key) do nothing;

create table if not exists public.admin_action_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_action_logs_created on public.admin_action_logs(created_at desc);
alter table public.admin_action_logs enable row level security;
revoke all on public.admin_action_logs from anon, authenticated;

alter table public.user_reports add column if not exists status text not null default 'open';
alter table public.user_reports add column if not exists admin_note text not null default '';
alter table public.user_reports add column if not exists reviewed_by uuid references auth.users(id) on delete set null;
alter table public.user_reports add column if not exists reviewed_at timestamptz;
alter table public.user_reports drop constraint if exists user_reports_admin_status_check;
alter table public.user_reports add constraint user_reports_admin_status_check check(status in ('open','reviewed','dismissed'));
create index if not exists user_reports_admin_queue on public.user_reports(status,created_at desc);

create or replace function public.is_vibesync_admin()
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
  select auth.uid() is not null and exists(select 1 from public.vibesync_admins a where a.user_id=auth.uid());
$$;
revoke all on function public.is_vibesync_admin() from public;
grant execute on function public.is_vibesync_admin() to authenticated;

create or replace function public.track_site_activity(p_session_id uuid,p_page text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare page_value text:=case when p_page in ('chats','requests','discover','match','groups','calls','profile','games') then p_page else 'chats' end;
begin
  if p_session_id is null then return; end if;
  insert into public.site_activity(session_id,user_id,page_key,last_seen_at)
  values(p_session_id,auth.uid(),page_value,now())
  on conflict(session_id) do update set user_id=coalesce(excluded.user_id,public.site_activity.user_id),page_key=excluded.page_key,last_seen_at=now();
  insert into public.site_activity_events(session_id,user_id,page_key,seen_at) values(p_session_id,auth.uid(),page_value,now());
  delete from public.site_activity where last_seen_at<now()-interval '30 days';
  delete from public.site_activity_events where seen_at<now()-interval '30 days';
end; $$;
revoke all on function public.track_site_activity(uuid,text) from public;
grant execute on function public.track_site_activity(uuid,text) to anon,authenticated;

create or replace function public.get_public_site_status()
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce((select s.value from public.admin_settings s where s.setting_key='maintenance'),
    '{"enabled":false,"message":""}'::jsonb);
$$;
revoke all on function public.get_public_site_status() from public;
grant execute on function public.get_public_site_status() to anon,authenticated;

create or replace function public.admin_require_access()
returns void language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  if not public.is_vibesync_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
end; $$;
revoke all on function public.admin_require_access() from public;
grant execute on function public.admin_require_access() to authenticated;

create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin
  perform public.admin_require_access();
  select jsonb_build_object(
    'users',(select count(*) from public.profiles),
    'active_now',(select count(distinct session_id) from public.site_activity where last_seen_at>now()-interval '5 minutes'),
    'new_users_today',(select count(*) from public.profiles where created_at>=date_trunc('day',now())),
    'messages_today',(select count(*) from public.messages where created_at>=date_trunc('day',now())),
    'open_reports',(select count(*) from public.user_reports where status='open'),
    'active_calls',(select count(*) from public.voice_calls where status in ('ringing','active')),
    'active_games',(select count(*) from public.game_sessions where status in ('waiting','active')),
    'traffic',(select coalesce(jsonb_agg(jsonb_build_object('hour',hour_start,'visitors',visitors) order by hour_start),'[]'::jsonb)
      from (select h.hour_start,count(distinct a.session_id)::integer visitors from generate_series(date_trunc('hour',now())-interval '23 hours',date_trunc('hour',now()),interval '1 hour') h(hour_start)
       left join public.site_activity_events a on a.seen_at>=h.hour_start and a.seen_at<h.hour_start+interval '1 hour'
       group by h.hour_start) t),
    'maintenance',(select coalesce(s.value,'{"enabled":false,"message":""}'::jsonb) from public.admin_settings s where s.setting_key='maintenance')
  ) into result;
  return result;
end; $$;

create or replace function public.admin_live_traffic()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin
  perform public.admin_require_access();
  select coalesce(jsonb_agg(jsonb_build_object('session_id',a.session_id,'user_id',a.user_id,'username',p.username,
    'display_name',p.display_name,'avatar_url',p.avatar_url,'page',a.page_key,'last_seen_at',a.last_seen_at,
    'is_online',a.last_seen_at>now()-interval '5 minutes') order by a.last_seen_at desc),'[]'::jsonb)
  into result from public.site_activity a left join public.profiles p on p.id=a.user_id
  where a.last_seen_at>now()-interval '30 minutes';
  return result;
end; $$;

create or replace function public.admin_list_users(p_search text default '',p_limit integer default 50,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; term text:=lower(trim(coalesce(p_search,''))); page_size integer:=least(greatest(coalesce(p_limit,50),1),100); skip_count integer:=greatest(coalesce(p_offset,0),0);
begin
  perform public.admin_require_access();
  select jsonb_build_object(
    'total',(select count(*) from public.profiles p where term='' or p.username ilike '%'||term||'%' or p.display_name ilike '%'||term||'%'),
    'items',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'username',q.username,'display_name',q.display_name,'avatar_url',q.avatar_url,'created_at',q.created_at,'reports_received',q.reports_received) order by q.created_at desc),'[]'::jsonb)
      from (select p.id,p.username,p.display_name,p.avatar_url,p.created_at,(select count(*) from public.user_reports r where r.reported_user_id=p.id) reports_received
       from public.profiles p where term='' or p.username ilike '%'||term||'%' or p.display_name ilike '%'||term||'%'
       order by p.created_at desc limit page_size offset skip_count) q)
  ) into result;
  return result;
end; $$;

create or replace function public.admin_list_reports(p_status text default 'open',p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; filter_status text:=case when p_status in ('open','reviewed','dismissed') then p_status else 'open' end;
begin
  perform public.admin_require_access();
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'reason',r.reason,'status',r.status,'admin_note',r.admin_note,'created_at',r.created_at,
   'reporter',jsonb_build_object('id',rp.id,'username',rp.username,'display_name',rp.display_name),
   'reported',jsonb_build_object('id',tp.id,'username',tp.username,'display_name',tp.display_name)) order by r.created_at desc),'[]'::jsonb)
  into result from (select * from public.user_reports where status=filter_status order by created_at desc limit least(greatest(coalesce(p_limit,50),1),100)) r
  join public.profiles rp on rp.id=r.reporter_id join public.profiles tp on tp.id=r.reported_user_id;
  return result;
end; $$;

create or replace function public.admin_review_report(p_report_id uuid,p_status text,p_note text default '')
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare next_status text:=case when p_status in ('reviewed','dismissed') then p_status else null end;
begin
  perform public.admin_require_access();
  if next_status is null then raise exception 'Choose reviewed or dismissed'; end if;
  update public.user_reports set status=next_status,admin_note=left(coalesce(p_note,''),1000),reviewed_by=auth.uid(),reviewed_at=now() where id=p_report_id;
  if not found then raise exception 'Report not found'; end if;
  insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'report.'||next_status,jsonb_build_object('report_id',p_report_id));
end; $$;

create or replace function public.admin_set_maintenance(p_enabled boolean,p_message text default '')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare setting_value jsonb;
begin
  perform public.admin_require_access();
  setting_value=jsonb_build_object('enabled',coalesce(p_enabled,false),'message',left(coalesce(nullif(trim(p_message),''),'Vibesync is taking a short maintenance break. Please check back soon.'),300));
  insert into public.admin_settings(setting_key,value,updated_at,updated_by) values('maintenance',setting_value,now(),auth.uid())
  on conflict(setting_key) do update set value=excluded.value,updated_at=now(),updated_by=auth.uid();
  insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),case when p_enabled then 'maintenance.enabled' else 'maintenance.disabled' end,setting_value);
  return setting_value;
end; $$;

create or replace function public.admin_action_log_list(p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin
  perform public.admin_require_access();
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'action',l.action,'details',l.details,'created_at',l.created_at,'actor',coalesce(p.display_name,'Admin')) order by l.created_at desc),'[]'::jsonb)
  into result from (select * from public.admin_action_logs order by created_at desc limit least(greatest(coalesce(p_limit,100),1),200)) l
  left join public.profiles p on p.id=l.actor_id;
  return result;
end; $$;

revoke all on function public.admin_overview() from public;
revoke all on function public.admin_live_traffic() from public;
revoke all on function public.admin_list_users(text,integer,integer) from public;
revoke all on function public.admin_list_reports(text,integer) from public;
revoke all on function public.admin_review_report(uuid,text,text) from public;
revoke all on function public.admin_set_maintenance(boolean,text) from public;
revoke all on function public.admin_action_log_list(integer) from public;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_live_traffic() to authenticated;
grant execute on function public.admin_list_users(text,integer,integer) to authenticated;
grant execute on function public.admin_list_reports(text,integer) to authenticated;
grant execute on function public.admin_review_report(uuid,text,text) to authenticated;
grant execute on function public.admin_set_maintenance(boolean,text) to authenticated;
grant execute on function public.admin_action_log_list(integer) to authenticated;

-- After registering the owner account, replace this UUID with its auth.users.id:
-- insert into public.vibesync_admins(user_id) values ('YOUR-AUTH-USER-UUID') on conflict do nothing;

-- Account moderation and longer-term site controls. Safe to run again after each update.
create table if not exists public.admin_user_bans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null default '',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.admin_user_bans enable row level security;
revoke all on public.admin_user_bans from anon, authenticated;

insert into public.admin_settings(setting_key,value)
values ('features','{"registration_enabled":true,"attachments_enabled":true,"calls_enabled":true,"games_enabled":true}'::jsonb)
on conflict(setting_key) do nothing;

-- Registration stays disabled at the Auth database boundary, not only in the UI.
create or replace function public.vibesync_guard_new_registration()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if coalesce((select (value->>'registration_enabled')::boolean from public.admin_settings where setting_key='features'),true)=false then
    raise exception 'New Vibesync registrations are temporarily paused' using errcode='P0001';
  end if;
  return new;
end; $$;
drop trigger if exists vibesync_registration_gate on auth.users;
create trigger vibesync_registration_gate before insert on auth.users for each row execute function public.vibesync_guard_new_registration();

create or replace function public.is_current_account_active()
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
  select auth.uid() is null or not exists(select 1 from public.admin_user_bans b where b.user_id=auth.uid());
$$;
revoke all on function public.is_current_account_active() from public;
grant execute on function public.is_current_account_active() to authenticated;

create or replace function public.current_account_access()
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce((select jsonb_build_object('banned',true,'reason',b.reason) from public.admin_user_bans b where b.user_id=auth.uid()),'{"banned":false,"reason":""}'::jsonb);
$$;
revoke all on function public.current_account_access() from public;
grant execute on function public.current_account_access() to authenticated;

-- Restrictive policies layer account bans over each table's existing access rules.
do $$ declare table_name text; begin
  foreach table_name in array array['profiles','friend_requests','friendships','vibe_requests','vibe_matches','messages','chat_preferences','message_reactions','pinned_messages','user_blocks','user_reports','shared_items','shared_votes','shared_item_events','pair_journal_entries','group_rooms','group_members','group_messages','group_invites','group_polls','group_poll_votes','group_poll_events','voice_calls','voice_call_signals','game_sessions','game_participants','game_events'] loop
    if to_regclass('public.'||table_name) is not null then
      execute format('drop policy if exists account_ban_guard on public.%I',table_name);
      execute format('create policy account_ban_guard on public.%I as restrictive for all to authenticated using (public.is_current_account_active()) with check (public.is_current_account_active())',table_name);
    end if;
  end loop;
end $$;

create or replace function public.get_public_site_status()
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce((select s.value from public.admin_settings s where s.setting_key='maintenance'),
    '{"enabled":false,"message":""}'::jsonb) || jsonb_build_object('features',coalesce((select f.value from public.admin_settings f where f.setting_key='features'),'{"registration_enabled":true,"attachments_enabled":true,"calls_enabled":true,"games_enabled":true}'::jsonb));
$$;
revoke all on function public.get_public_site_status() from public;
grant execute on function public.get_public_site_status() to anon,authenticated;

create or replace function public.admin_list_users(p_search text default '',p_limit integer default 50,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; term text:=lower(trim(coalesce(p_search,''))); page_size integer:=least(greatest(coalesce(p_limit,50),1),100); skip_count integer:=greatest(coalesce(p_offset,0),0);
begin
  perform public.admin_require_access();
  select jsonb_build_object(
    'total',(select count(*) from public.profiles p where term='' or p.username ilike '%'||term||'%' or p.display_name ilike '%'||term||'%'),
    'items',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'username',q.username,'display_name',q.display_name,'avatar_url',q.avatar_url,'created_at',q.created_at,'reports_received',q.reports_received,'banned',q.banned,'ban_reason',q.ban_reason) order by q.created_at desc),'[]'::jsonb)
      from (select p.id,p.username,p.display_name,p.avatar_url,p.created_at,(select count(*) from public.user_reports r where r.reported_user_id=p.id) reports_received,(b.user_id is not null) banned,coalesce(b.reason,'') ban_reason
       from public.profiles p left join public.admin_user_bans b on b.user_id=p.id where term='' or p.username ilike '%'||term||'%' or p.display_name ilike '%'||term||'%'
       order by p.created_at desc limit page_size offset skip_count) q)
  ) into result;
  return result;
end; $$;

create or replace function public.admin_set_user_ban(p_user_id uuid,p_banned boolean,p_reason text default '')
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform public.admin_require_access();
  if p_user_id=auth.uid() then raise exception 'You cannot change access for your own admin account'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'User profile not found'; end if;
  if coalesce(p_banned,false) and exists(select 1 from public.vibesync_admins where user_id=p_user_id) then raise exception 'Remove admin access before banning this account'; end if;
  if coalesce(p_banned,false) then
    insert into public.admin_user_bans(user_id,reason,updated_by,updated_at) values(p_user_id,left(trim(coalesce(p_reason,'')),500),auth.uid(),now())
    on conflict(user_id) do update set reason=excluded.reason,updated_by=auth.uid(),updated_at=now();
  else delete from public.admin_user_bans where user_id=p_user_id; end if;
  insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),case when p_banned then 'user.banned' else 'user.unbanned' end,jsonb_build_object('user_id',p_user_id,'reason',left(trim(coalesce(p_reason,'')),500)));
end; $$;

create or replace function public.admin_list_admins()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin
  perform public.admin_require_access();
  select coalesce(jsonb_agg(jsonb_build_object('id',a.user_id,'email',u.email,'display_name',p.display_name,'created_at',a.created_at) order by a.created_at),'[]'::jsonb)
  into result from public.vibesync_admins a join auth.users u on u.id=a.user_id left join public.profiles p on p.id=a.user_id;
  return result;
end; $$;

create or replace function public.admin_change_admin(p_email text,p_add boolean)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare target_id uuid; admin_count integer;
begin
  perform public.admin_require_access();
  select id into target_id from auth.users where lower(email)=lower(trim(coalesce(p_email,''))) limit 1;
  if target_id is null then raise exception 'No registered account uses that email'; end if;
  if coalesce(p_add,false) then
    insert into public.vibesync_admins(user_id) values(target_id) on conflict(user_id) do nothing;
  else
    if target_id=auth.uid() then raise exception 'Use another admin account to remove your own access'; end if;
    select count(*) into admin_count from public.vibesync_admins;
    if admin_count<=1 then raise exception 'The last admin cannot be removed'; end if;
    delete from public.vibesync_admins where user_id=target_id;
  end if;
  insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),case when p_add then 'admin.added' else 'admin.removed' end,jsonb_build_object('target_user_id',target_id,'email',lower(trim(p_email))));
end; $$;

create or replace function public.admin_set_features(p_features jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare old_features jsonb; next_features jsonb; key_name text; key_value jsonb;
begin
  perform public.admin_require_access();
  if jsonb_typeof(p_features)<>'object' then raise exception 'Feature settings must be an object'; end if;
  select coalesce(value,'{}'::jsonb) into old_features from public.admin_settings where setting_key='features';
  next_features:=coalesce(old_features,'{}'::jsonb);
  for key_name,key_value in select key,value from jsonb_each(p_features) loop
    if key_name not in ('registration_enabled','attachments_enabled','calls_enabled','games_enabled') or jsonb_typeof(key_value)<>'boolean' then raise exception 'Invalid feature setting'; end if;
    next_features:=jsonb_set(next_features,array[key_name],key_value,true);
  end loop;
  insert into public.admin_settings(setting_key,value,updated_at,updated_by) values('features',next_features,now(),auth.uid())
  on conflict(setting_key) do update set value=excluded.value,updated_at=now(),updated_by=auth.uid();
  insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'site.features_updated',next_features);
  return next_features;
end; $$;

revoke all on function public.admin_set_user_ban(uuid,boolean,text) from public;
revoke all on function public.admin_list_admins() from public;
revoke all on function public.admin_change_admin(text,boolean) from public;
revoke all on function public.admin_set_features(jsonb) from public;
grant execute on function public.admin_set_user_ban(uuid,boolean,text) to authenticated;
grant execute on function public.admin_list_admins() to authenticated;
grant execute on function public.admin_change_admin(text,boolean) to authenticated;
grant execute on function public.admin_set_features(jsonb) to authenticated;

-- Server-side feature guards prevent bypassing the site's controls through REST calls.
create or replace function public.site_feature_enabled(p_feature text)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
  select case when p_feature in ('registration_enabled','attachments_enabled','calls_enabled','games_enabled')
    then coalesce((select (value->>p_feature)::boolean from public.admin_settings where setting_key='features'),true)
    else false end;
$$;
revoke all on function public.site_feature_enabled(text) from public;
grant execute on function public.site_feature_enabled(text) to authenticated;

do $$ begin
  if to_regclass('public.messages') is not null then
    drop policy if exists feature_attachments_guard on public.messages;
    create policy feature_attachments_guard on public.messages as restrictive for insert to authenticated
      with check (attachment_path is null or public.site_feature_enabled('attachments_enabled'));
  end if;
  if to_regclass('public.voice_calls') is not null then
    drop policy if exists feature_calls_guard on public.voice_calls;
    create policy feature_calls_guard on public.voice_calls as restrictive for insert to authenticated
      with check (public.site_feature_enabled('calls_enabled'));
  end if;
  if to_regclass('public.game_sessions') is not null then
    drop policy if exists feature_games_guard on public.game_sessions;
    create policy feature_games_guard on public.game_sessions as restrictive for insert to authenticated
      with check (public.site_feature_enabled('games_enabled'));
  end if;
end $$;

revoke all on function public.vibesync_guard_new_registration() from public;
