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

-- The Edge Function uses the project service role for admin-only table access.
-- Keep these grants off anon/authenticated; the service key stays server-side.
grant select on public.vibesync_admins to service_role;
grant select,insert,update,delete on public.admin_user_bans to service_role;
grant insert on public.admin_action_logs to service_role;
grant usage,select on sequence public.admin_action_logs_id_seq to service_role;

-- create_voice_call is SECURITY DEFINER, so the voice_calls RLS insert policy
-- cannot enforce the calls switch by itself. Gate the RPC directly as well.
create or replace function public.create_voice_call(target uuid, requested_type text default 'voice')
returns uuid language plpgsql security definer set search_path=public as $$
declare call_id uuid; caller uuid:=auth.uid(); first_user uuid; second_user uuid;
begin
  if caller is null or target is null or caller=target then raise exception 'Choose a valid person to call'; end if;
  if requested_type not in ('voice','video') then raise exception 'Choose a valid call type'; end if;
  if not public.site_feature_enabled('calls_enabled') then raise exception 'Voice and video calls are temporarily disabled'; end if;
  first_user=least(caller,target); second_user=greatest(caller,target);
  perform pg_advisory_xact_lock(hashtextextended('vibesync_voice_call_create',3));
  update public.voice_calls set status='missed',ended_at=now(),updated_at=now()
    where status='ringing' and created_at<now()-interval '60 seconds';
  update public.voice_calls set status='ended',ended_at=now(),updated_at=now()
    where status='active' and updated_at<now()-interval '2 minutes';
  if public.is_pair_blocked(caller,target) then raise exception 'Calls are unavailable for this chat'; end if;
  if not (exists(select 1 from public.friendships f where f.status='accepted' and f.user_a=first_user and f.user_b=second_user)
    or exists(select 1 from public.vibe_matches m where m.user_a=first_user and m.user_b=second_user)) then
    raise exception 'Voice calls are available between friends and Vibe matches';
  end if;
  if exists(select 1 from public.voice_calls c where c.status in ('ringing','active') and (c.caller_id in (caller,target) or c.callee_id in (caller,target))) then
    raise exception 'One of you is already on a call';
  end if;
  insert into public.voice_calls(caller_id,callee_id,call_type) values(caller,target,requested_type) returning id into call_id;
  return call_id;
end; $$;
revoke all on function public.create_voice_call(uuid,text) from public;
grant execute on function public.create_voice_call(uuid,text) to authenticated;

-- Durable moderation and operations tools (safe to re-run).
alter table public.vibesync_admins add column if not exists role text not null default 'full_admin';
alter table public.vibesync_admins drop constraint if exists vibesync_admins_role_check;
alter table public.vibesync_admins add constraint vibesync_admins_role_check check(role in ('support','moderator','full_admin'));
alter table public.admin_user_bans add column if not exists expires_at timestamptz;
alter table public.admin_user_bans add column if not exists reason text not null default '';
alter table public.admin_user_bans add column if not exists updated_by uuid references auth.users(id) on delete set null;
alter table public.admin_user_bans add column if not exists updated_at timestamptz not null default now();

create table if not exists public.account_appeals (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 message text not null check(length(message) between 10 and 2000), status text not null default 'pending' check(status in ('pending','restored','declined')),
 admin_note text not null default '', reviewed_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), reviewed_at timestamptz
);
create unique index if not exists account_appeals_one_pending on public.account_appeals(user_id) where status='pending';
alter table public.account_appeals enable row level security;
revoke all on public.account_appeals from anon,authenticated;

create table if not exists public.attachment_cleanup_runs (
 id bigint generated always as identity primary key, started_at timestamptz not null default now(), finished_at timestamptz,
 status text not null default 'running' check(status in ('running','succeeded','partial','failed')),
 checked integer not null default 0, deleted integer not null default 0, failed integer not null default 0, details text not null default ''
);
alter table public.attachment_cleanup_runs enable row level security;
revoke all on public.attachment_cleanup_runs from anon,authenticated;

create table if not exists public.site_announcements (
 id uuid primary key default gen_random_uuid(), title text not null, body text not null,
 status text not null default 'draft' check(status in ('draft','scheduled','published','archived')),
 scheduled_at timestamptz, ends_at timestamptz, created_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now(), created_at timestamptz not null default now()
);
alter table public.site_announcements enable row level security;
revoke all on public.site_announcements from anon,authenticated;

create or replace function public.admin_require_capability(p_capability text)
returns void language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare actor_role text;
begin
 select role into actor_role from public.vibesync_admins where user_id=auth.uid();
 if actor_role is null then raise exception 'Admin access required' using errcode='42501'; end if;
 if actor_role='full_admin' then return; end if;
 if p_capability in ('read_users','read_safety','read_logs','read_cleanup') then return; end if;
 if actor_role='moderator' and p_capability in ('review_reports','review_appeals','temporary_ban') then return; end if;
 if actor_role='support' and p_capability='review_appeals' then return; end if;
 raise exception 'Your admin role cannot perform this action' using errcode='42501';
end; $$;
revoke all on function public.admin_require_capability(text) from public;
grant execute on function public.admin_require_capability(text) to authenticated;

create or replace function public.is_current_account_active()
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select auth.uid() is null or not exists(select 1 from public.admin_user_bans b where b.user_id=auth.uid() and (b.expires_at is null or b.expires_at>now()));
$$;
create or replace function public.current_account_access()
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce((select jsonb_build_object('banned',true,'reason',b.reason,'expires_at',b.expires_at) from public.admin_user_bans b where b.user_id=auth.uid() and (b.expires_at is null or b.expires_at>now())),'{"banned":false,"reason":""}'::jsonb);
$$;
revoke all on function public.is_current_account_active() from public;
revoke all on function public.current_account_access() from public;
grant execute on function public.is_current_account_active() to authenticated;
grant execute on function public.current_account_access() to authenticated;

create or replace function public.submit_account_appeal(p_message text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare appeal_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in to submit an appeal'; end if;
 if not exists(select 1 from public.admin_user_bans b where b.user_id=auth.uid() and (b.expires_at is null or b.expires_at>now())) then raise exception 'There is no active restriction to appeal'; end if;
 insert into public.account_appeals(user_id,message) values(auth.uid(),trim(p_message)) returning id into appeal_id;
 return jsonb_build_object('id',appeal_id,'status','pending');
end; $$;
create or replace function public.account_appeal_status()
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce((select jsonb_build_object('id',id,'status',status,'message',message,'admin_note',admin_note,'created_at',created_at,'reviewed_at',reviewed_at) from public.account_appeals where user_id=auth.uid() order by created_at desc limit 1),'{}'::jsonb);
$$;
revoke all on function public.submit_account_appeal(text) from public;
revoke all on function public.account_appeal_status() from public;
grant execute on function public.submit_account_appeal(text) to authenticated;
grant execute on function public.account_appeal_status() to authenticated;

create or replace function public.admin_set_user_ban(p_user_id uuid,p_banned boolean,p_reason text default '',p_duration_minutes integer default null)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare expiry timestamptz;
begin
 perform public.admin_require_capability(case when p_banned then 'temporary_ban' else 'temporary_ban' end);
 if p_banned and p_duration_minutes is null and not exists(select 1 from public.vibesync_admins where user_id=auth.uid() and role='full_admin') then raise exception 'Only a full administrator can issue permanent bans'; end if;
 if p_user_id=auth.uid() then raise exception 'You cannot change access for your own admin account'; end if;
 if exists(select 1 from public.vibesync_admins where user_id=p_user_id) then raise exception 'Remove admin access before changing this account'; end if;
 if p_banned then
   if p_duration_minutes is not null and (p_duration_minutes<1 or p_duration_minutes>43200) then raise exception 'Ban duration must be between 1 minute and 30 days'; end if;
   expiry:=case when p_duration_minutes is null then null else now()+make_interval(mins=>p_duration_minutes) end;
   insert into public.admin_user_bans(user_id,reason,updated_by,updated_at,expires_at) values(p_user_id,left(trim(coalesce(p_reason,'')),500),auth.uid(),now(),expiry)
   on conflict(user_id) do update set reason=excluded.reason,updated_by=auth.uid(),updated_at=now(),expires_at=excluded.expires_at;
 else delete from public.admin_user_bans where user_id=p_user_id; end if;
 insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),case when p_banned then 'user.banned' else 'user.unbanned' end,jsonb_build_object('user_id',p_user_id,'reason',left(trim(coalesce(p_reason,'')),500),'expires_at',expiry));
end; $$;
revoke all on function public.admin_set_user_ban(uuid,boolean,text,integer) from public;
revoke all on function public.admin_set_user_ban(uuid,boolean,text) from public,authenticated;
grant execute on function public.admin_set_user_ban(uuid,boolean,text,integer) to authenticated;

create or replace function public.admin_list_admins()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin perform public.admin_require_access();
 select coalesce(jsonb_agg(jsonb_build_object('id',a.user_id,'email',u.email,'display_name',p.display_name,'created_at',a.created_at,'role',a.role) order by a.created_at),'[]'::jsonb)
 into result from public.vibesync_admins a join auth.users u on u.id=a.user_id left join public.profiles p on p.id=a.user_id;
 return result; end; $$;

create or replace function public.admin_current_role()
returns text language sql stable security definer set search_path=pg_catalog,public as $$
 select role from public.vibesync_admins where user_id=auth.uid();
$$;

create or replace function public.admin_change_admin(p_email text,p_add boolean)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare target_id uuid; admin_count integer;
begin perform public.admin_require_capability('manage_admins');
 select id into target_id from auth.users where lower(email)=lower(trim(coalesce(p_email,''))) limit 1;
 if target_id is null then raise exception 'No registered account uses that email'; end if;
 if p_add then insert into public.vibesync_admins(user_id,role) values(target_id,'support') on conflict(user_id) do nothing;
 else if target_id=auth.uid() then raise exception 'Use another full administrator to remove your own access'; end if;
 select count(*) into admin_count from public.vibesync_admins; if admin_count<=1 then raise exception 'The last admin cannot be removed'; end if;
 delete from public.vibesync_admins where user_id=target_id; end if;
 insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),case when p_add then 'admin.added' else 'admin.removed' end,jsonb_build_object('target_user_id',target_id,'email',lower(trim(p_email))));
end; $$;
create or replace function public.admin_update_admin_role(p_user_id uuid,p_role text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin perform public.admin_require_capability('manage_admins');
 if p_role not in ('support','moderator','full_admin') then raise exception 'Choose a valid admin role'; end if;
 if p_user_id=auth.uid() then raise exception 'You cannot change your own role'; end if;
 update public.vibesync_admins set role=p_role where user_id=p_user_id;
 if not found then raise exception 'Admin account not found'; end if;
 insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'admin.role_changed',jsonb_build_object('target_user_id',p_user_id,'role',p_role));
end; $$;
revoke all on function public.admin_update_admin_role(uuid,text) from public;
grant execute on function public.admin_update_admin_role(uuid,text) to authenticated;

create or replace function public.admin_review_appeal(p_appeal_id uuid,p_status text,p_note text default '')
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare target_id uuid;
begin perform public.admin_require_capability('review_appeals');
 if p_status not in ('restored','declined') then raise exception 'Choose restored or declined'; end if;
 update public.account_appeals set status=p_status,admin_note=left(coalesce(p_note,''),1000),reviewed_by=auth.uid(),reviewed_at=now() where id=p_appeal_id and status='pending' returning user_id into target_id;
 if target_id is null then raise exception 'Pending appeal not found'; end if;
 if p_status='restored' then delete from public.admin_user_bans where user_id=target_id; end if;
 insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'appeal.'||p_status,jsonb_build_object('appeal_id',p_appeal_id,'user_id',target_id));
end; $$;
create or replace function public.admin_list_appeals(p_status text default 'pending')
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin perform public.admin_require_capability('review_appeals');
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'user_id',a.user_id,'message',a.message,'status',a.status,'admin_note',a.admin_note,'created_at',a.created_at,'reviewed_at',a.reviewed_at,'profile',jsonb_build_object('display_name',p.display_name,'username',p.username,'avatar_url',p.avatar_url)) order by a.created_at desc),'[]'::jsonb)
 into result from public.account_appeals a left join public.profiles p on p.id=a.user_id where p_status='all' or a.status=p_status;
 return result; end; $$;

create or replace function public.admin_user_safety(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin perform public.admin_require_capability('read_safety');
 select jsonb_build_object('reports',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'reason',r.reason,'status',r.status,'created_at',r.created_at,'reporter',rp.display_name) order by r.created_at desc) from public.user_reports r left join public.profiles rp on rp.id=r.reporter_id where r.reported_user_id=p_user_id),'[]'::jsonb),'bans',coalesce((select jsonb_agg(jsonb_build_object('reason',b.reason,'updated_at',b.updated_at,'expires_at',b.expires_at)) from public.admin_user_bans b where b.user_id=p_user_id),'[]'::jsonb),'appeals',coalesce((select jsonb_agg(jsonb_build_object('status',a.status,'message',a.message,'admin_note',a.admin_note,'created_at',a.created_at,'reviewed_at',a.reviewed_at) order by a.created_at desc) from public.account_appeals a where a.user_id=p_user_id),'[]'::jsonb)) into result;
 return result; end; $$;

create or replace function public.admin_list_sessions(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin perform public.admin_require_capability('manage_sessions');
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'created_at',s.created_at,'updated_at',s.updated_at,'aal',s.aal) order by s.updated_at desc),'[]'::jsonb) into result from auth.sessions s where s.user_id=p_user_id;
 return result; end; $$;
create or replace function public.admin_revoke_sessions(p_user_id uuid)
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare removed integer;
begin perform public.admin_require_capability('manage_sessions');
 if exists(select 1 from public.vibesync_admins where user_id=p_user_id) then raise exception 'Admin sessions require a full administrator to manage separately'; end if;
 delete from auth.sessions where user_id=p_user_id; get diagnostics removed=row_count;
 insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'user.sessions_revoked',jsonb_build_object('user_id',p_user_id,'count',removed)); return removed; end; $$;

create or replace function public.admin_search_action_logs(p_actor text default '',p_action text default '',p_user text default '',p_from timestamptz default null,p_to timestamptz default null,p_limit integer default 300)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; actor_filter text:=lower(trim(coalesce(p_actor,''))); action_filter text:=lower(trim(coalesce(p_action,''))); user_filter text:=lower(trim(coalesce(p_user,'')));
begin perform public.admin_require_capability('read_logs');
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'actor',q.actor,'actor_email',q.actor_email,'action',q.action,'details',q.details,'created_at',q.created_at) order by q.created_at desc),'[]'::jsonb) into result from (
  select l.id,coalesce(p.display_name,'Admin') actor,u.email actor_email,l.action,l.details,l.created_at from public.admin_action_logs l left join public.profiles p on p.id=l.actor_id left join auth.users u on u.id=l.actor_id
  where (actor_filter='' or lower(coalesce(p.display_name,'')||' '||coalesce(u.email,'')) like '%'||actor_filter||'%') and (action_filter='' or lower(l.action) like '%'||action_filter||'%')
  and (user_filter='' or lower(l.details::text) like '%'||user_filter||'%') and (p_from is null or l.created_at>=p_from) and (p_to is null or l.created_at<=p_to)
  order by l.created_at desc limit least(greatest(coalesce(p_limit,300),1),1000)
 ) q; return result; end; $$;

create or replace function public.admin_upsert_announcement(p_id uuid,p_title text,p_body text,p_status text,p_scheduled_at timestamptz default null,p_ends_at timestamptz default null)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare result_id uuid;
begin perform public.admin_require_capability('manage_site');
 if p_status not in ('draft','scheduled','published','archived') then raise exception 'Invalid announcement status'; end if;
 if length(trim(coalesce(p_title,''))) not between 3 and 100 or length(trim(coalesce(p_body,''))) not between 5 and 1000 then raise exception 'Title or announcement text length is invalid'; end if;
 if p_status='scheduled' and p_scheduled_at is null then raise exception 'Choose when this announcement should appear'; end if;
 if p_id is null then insert into public.site_announcements(title,body,status,scheduled_at,ends_at,created_by) values(trim(p_title),trim(p_body),p_status,p_scheduled_at,p_ends_at,auth.uid()) returning id into result_id;
 else update public.site_announcements set title=trim(p_title),body=trim(p_body),status=p_status,scheduled_at=p_scheduled_at,ends_at=p_ends_at,updated_at=now() where id=p_id returning id into result_id; if result_id is null then raise exception 'Announcement not found'; end if; end if;
 insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'announcement.saved',jsonb_build_object('announcement_id',result_id,'status',p_status)); return result_id; end; $$;
create or replace function public.admin_list_announcements()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin perform public.admin_require_capability('manage_site'); select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) into result from public.site_announcements a; return result; end; $$;

create or replace function public.admin_attachment_cleanup_health()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin perform public.admin_require_capability('read_cleanup');
 select jsonb_build_object('tracked_files',count(*) filter(where attachment_path is not null),'tracked_bytes',coalesce(sum(attachment_size) filter(where attachment_path is not null),0),'expired_pending',count(*) filter(where attachment_path is not null and attachment_deleted_at is null and (expires_at<=now() or deleted_at is not null)),
 'providers',(select coalesce(jsonb_object_agg(provider,file_count),'{}'::jsonb) from (select coalesce(attachment_provider,'supabase') provider,count(*) file_count from public.messages where attachment_path is not null group by coalesce(attachment_provider,'supabase')) p)) into result from public.messages;
 result:=result||jsonb_build_object('runs',(select coalesce(jsonb_agg(to_jsonb(r) order by started_at desc),'[]'::jsonb) from (select * from public.attachment_cleanup_runs order by started_at desc limit 30) r));
 return result; end; $$;

create or replace function public.get_public_site_status()
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce((select s.value from public.admin_settings s where s.setting_key='maintenance'),'{}'::jsonb)
 || jsonb_build_object('features',coalesce((select f.value from public.admin_settings f where f.setting_key='features'),'{}'::jsonb),
 'announcement',(select jsonb_build_object('id',a.id,'title',a.title,'body',a.body,'ends_at',a.ends_at) from public.site_announcements a where (a.status='published' or (a.status='scheduled' and a.scheduled_at<=now())) and (a.ends_at is null or a.ends_at>now()) order by coalesce(a.scheduled_at,a.created_at) desc limit 1));
$$;

-- Apply capability checks to existing moderator-facing mutations.
create or replace function public.admin_review_report(p_report_id uuid,p_status text,p_note text default '')
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare next_status text:=case when p_status in ('reviewed','dismissed') then p_status else null end;
begin perform public.admin_require_capability('review_reports'); if next_status is null then raise exception 'Choose reviewed or dismissed'; end if;
 update public.user_reports set status=next_status,admin_note=left(coalesce(p_note,''),1000),reviewed_by=auth.uid(),reviewed_at=now() where id=p_report_id;
 if not found then raise exception 'Report not found'; end if; insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'report.'||next_status,jsonb_build_object('report_id',p_report_id)); end; $$;
create or replace function public.admin_list_users(p_search text default '',p_limit integer default 50,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; term text:=lower(trim(coalesce(p_search,''))); page_size integer:=least(greatest(coalesce(p_limit,50),1),100); skip_count integer:=greatest(coalesce(p_offset,0),0);
begin perform public.admin_require_capability('read_users');
 select jsonb_build_object('total',(select count(*) from public.profiles p where term='' or p.username ilike '%'||term||'%' or p.display_name ilike '%'||term||'%'),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'username',q.username,'display_name',q.display_name,'avatar_url',q.avatar_url,'created_at',q.created_at,'reports_received',q.reports_received,'banned',q.banned,'ban_reason',q.ban_reason,'ban_expires_at',q.expires_at) order by q.created_at desc),'[]'::jsonb) from (
 select p.id,p.username,p.display_name,p.avatar_url,p.created_at,(select count(*) from public.user_reports r where r.reported_user_id=p.id) reports_received,(b.user_id is not null and (b.expires_at is null or b.expires_at>now())) banned,coalesce(b.reason,'') ban_reason,b.expires_at from public.profiles p left join public.admin_user_bans b on b.user_id=p.id where term='' or p.username ilike '%'||term||'%' or p.display_name ilike '%'||term||'%' order by p.created_at desc limit page_size offset skip_count) q)) into result; return result; end; $$;

create or replace function public.admin_list_reports(p_status text default 'open',p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; filter_status text:=case when p_status in ('open','reviewed','dismissed') then p_status else 'open' end;
begin perform public.admin_require_capability('review_reports');
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'reason',r.reason,'status',r.status,'admin_note',r.admin_note,'created_at',r.created_at,'reporter',jsonb_build_object('id',rp.id,'username',rp.username,'display_name',rp.display_name),'reported',jsonb_build_object('id',tp.id,'username',tp.username,'display_name',tp.display_name)) order by r.created_at desc),'[]'::jsonb)
 into result from (select * from public.user_reports where status=filter_status order by created_at desc limit least(greatest(coalesce(p_limit,50),1),100)) r left join public.profiles rp on rp.id=r.reporter_id left join public.profiles tp on tp.id=r.reported_user_id;
 return result; end; $$;
revoke all on function public.admin_list_reports(text,integer) from public;
grant execute on function public.admin_list_reports(text,integer) to authenticated;

create or replace function public.admin_set_maintenance(p_enabled boolean,p_message text default '')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare setting_value jsonb;
begin perform public.admin_require_capability('manage_site'); setting_value=jsonb_build_object('enabled',coalesce(p_enabled,false),'message',left(coalesce(nullif(trim(p_message),''),'Vibesync is taking a short maintenance break. Please check back soon.'),300));
 insert into public.admin_settings(setting_key,value,updated_at,updated_by) values('maintenance',setting_value,now(),auth.uid()) on conflict(setting_key) do update set value=excluded.value,updated_at=now(),updated_by=auth.uid();
 insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),case when p_enabled then 'maintenance.enabled' else 'maintenance.disabled' end,setting_value); return setting_value; end; $$;
create or replace function public.admin_set_features(p_features jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare old_features jsonb; next_features jsonb; key_name text; key_value jsonb;
begin perform public.admin_require_capability('manage_site'); if jsonb_typeof(p_features)<>'object' then raise exception 'Feature settings must be an object'; end if;
 select coalesce(value,'{}'::jsonb) into old_features from public.admin_settings where setting_key='features'; next_features:=coalesce(old_features,'{}'::jsonb);
 for key_name,key_value in select key,value from jsonb_each(p_features) loop if key_name not in ('registration_enabled','attachments_enabled','calls_enabled','games_enabled') or jsonb_typeof(key_value)<>'boolean' then raise exception 'Invalid feature setting'; end if; next_features:=jsonb_set(next_features,array[key_name],key_value,true); end loop;
 insert into public.admin_settings(setting_key,value,updated_at,updated_by) values('features',next_features,now(),auth.uid()) on conflict(setting_key) do update set value=excluded.value,updated_at=now(),updated_by=auth.uid();
 insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'site.features_updated',next_features); return next_features; end; $$;
revoke all on function public.admin_set_maintenance(boolean,text),public.admin_set_features(jsonb) from public;
grant execute on function public.admin_set_maintenance(boolean,text),public.admin_set_features(jsonb) to authenticated;

revoke all on function public.admin_review_appeal(uuid,text,text) from public;
revoke all on function public.admin_list_appeals(text) from public;
revoke all on function public.admin_user_safety(uuid) from public;
revoke all on function public.admin_list_sessions(uuid) from public;
revoke all on function public.admin_revoke_sessions(uuid) from public;
revoke all on function public.admin_search_action_logs(text,text,text,timestamptz,timestamptz,integer) from public;
revoke all on function public.admin_upsert_announcement(uuid,text,text,text,timestamptz,timestamptz) from public;
revoke all on function public.admin_list_announcements() from public;
revoke all on function public.admin_attachment_cleanup_health() from public;
grant execute on function public.admin_review_appeal(uuid,text,text),public.admin_list_appeals(text),public.admin_user_safety(uuid),public.admin_list_sessions(uuid),public.admin_revoke_sessions(uuid),public.admin_search_action_logs(text,text,text,timestamptz,timestamptz,integer),public.admin_upsert_announcement(uuid,text,text,text,timestamptz,timestamptz),public.admin_list_announcements(),public.admin_attachment_cleanup_health() to authenticated;
grant select,insert,update,delete on public.account_appeals,public.site_announcements,public.attachment_cleanup_runs to service_role;
grant usage,select on sequence public.attachment_cleanup_runs_id_seq to service_role;

create or replace function public.admin_list_admins()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin perform public.admin_require_capability('manage_admins');
 select coalesce(jsonb_agg(jsonb_build_object('id',a.user_id,'email',u.email,'display_name',p.display_name,'created_at',a.created_at,'role',a.role) order by a.created_at),'[]'::jsonb)
 into result from public.vibesync_admins a join auth.users u on u.id=a.user_id left join public.profiles p on p.id=a.user_id;
 return result; end; $$;

create or replace function public.admin_revoke_session(p_user_id uuid,p_session_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare removed integer;
begin perform public.admin_require_capability('manage_sessions');
 if exists(select 1 from public.vibesync_admins where user_id=p_user_id) then raise exception 'Admin sessions require a full administrator to manage separately'; end if;
 delete from auth.sessions where user_id=p_user_id and id=p_session_id; get diagnostics removed=row_count;
 if removed>0 then insert into public.admin_action_logs(actor_id,action,details) values(auth.uid(),'user.session_revoked',jsonb_build_object('user_id',p_user_id,'session_id',p_session_id)); end if;
 return removed>0; end; $$;
revoke all on function public.admin_list_admins() from public;
revoke all on function public.admin_revoke_session(uuid,uuid) from public;
revoke all on function public.admin_current_role() from public;
grant execute on function public.admin_list_admins(),public.admin_revoke_session(uuid,uuid) to authenticated;
grant execute on function public.admin_current_role() to authenticated;
