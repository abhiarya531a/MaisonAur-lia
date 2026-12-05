-- Vibesync database schema. Run in the Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null default '',
  bio text not null default '' check (char_length(bio) <= 160),
  status text not null default '' check (char_length(status) <= 80),
  birthday date,
  username_changed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists birthday date;
alter table public.profiles add column if not exists show_online boolean not null default true;
alter table public.profiles add column if not exists status_expires_at timestamptz;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists avatar_public_id text;
update public.profiles set status_expires_at=now()+interval '24 hours' where status<>'' and status_expires_at is null;
alter table public.profiles drop constraint if exists profiles_avatar_cloudinary_check;
alter table public.profiles add constraint profiles_avatar_cloudinary_check check (
 (avatar_url is null and avatar_public_id is null) or
 (avatar_url like 'https://res.cloudinary.com/%/image/upload/%' and split_part(avatar_public_id,'/',1)=id::text and split_part(avatar_public_id,'/',2)='avatar')
);
create or replace function public.username_available(wanted text)
returns boolean language sql stable security definer set search_path=public as $$
  select wanted ~ '^[a-z0-9_]{3,24}$' and not exists(select 1 from profiles where username=lower(wanted));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

create or replace function public.enforce_profile_rules()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  new.username=lower(trim(new.username));
  if tg_op='UPDATE' and new.username is distinct from old.username then
    if old.username_changed_at is not null and old.username_changed_at > now()-interval '15 days' then
      raise exception 'Username can only be changed every 15 days';
    end if;
    new.username_changed_at=now();
  elsif tg_op='INSERT' and new.username_changed_at is null then
    new.username_changed_at=now();
  end if;
  if tg_op='INSERT' then
    if coalesce(trim(new.status),'')='' then new.status_expires_at=null;
    else new.status_expires_at=now()+interval '24 hours';
    end if;
  elsif new.status is distinct from old.status or
        ((old.status_expires_at is null or old.status_expires_at<=now()) and new.status_expires_at>now()) then
    if coalesce(trim(new.status),'')='' then new.status_expires_at=null;
    else new.status_expires_at=now()+interval '24 hours';
    end if;
  else
    new.status_expires_at=old.status_expires_at;
  end if;
  return new;
end; $$;
drop trigger if exists profile_rules on public.profiles;
create trigger profile_rules before insert or update on public.profiles for each row execute function public.enforce_profile_rules();

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references profiles(id) on delete cascade,
  to_user uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','denied','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '24 hours',
  check (from_user<>to_user)
);
create index if not exists friend_requests_expiry on public.friend_requests(status,expires_at);
-- Keep only one pending request between each pair. Collapse existing duplicates first
-- so this migration also repairs databases where duplicate requests were sent.
with ranked_pending as (
  select id,row_number() over(partition by least(from_user,to_user),greatest(from_user,to_user) order by created_at,id) as position
  from public.friend_requests where status='pending'
)
update public.friend_requests r set status='denied'
from ranked_pending d where r.id=d.id and d.position>1;
create unique index if not exists friend_requests_one_pending_per_pair
  on public.friend_requests(least(from_user,to_user),greatest(from_user,to_user)) where status='pending';
alter table public.friend_requests drop constraint if exists friend_requests_status_check;
alter table public.friend_requests add constraint friend_requests_status_check
  check(status in ('pending','accepted','denied','expired','cancelled'));
create table if not exists public.friendships (
  user_a uuid not null references profiles(id) on delete cascade,
  user_b uuid not null references profiles(id) on delete cascade,
  status text not null default 'accepted' check (status in ('accepted','removed')),
  created_at timestamptz not null default now(),
  primary key(user_a,user_b), check(user_a<user_b)
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references profiles(id) on delete cascade,
  receiver_id uuid not null references profiles(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check(sender_id<>receiver_id)
);
create or replace function public.guard_message_update()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.id is distinct from old.id or new.sender_id is distinct from old.sender_id or new.receiver_id is distinct from old.receiver_id or new.created_at is distinct from old.created_at or new.attachment_path is distinct from old.attachment_path or new.attachment_name is distinct from old.attachment_name or new.attachment_type is distinct from old.attachment_type or new.attachment_size is distinct from old.attachment_size or new.attachment_provider is distinct from old.attachment_provider or new.attachment_resource_type is distinct from old.attachment_resource_type or new.attachment_compressed is distinct from old.attachment_compressed or new.expires_at is distinct from old.expires_at then
  raise exception 'Message identity cannot be changed';
 end if;
 if new.attachment_deleted_at is distinct from old.attachment_deleted_at and coalesce(auth.role(),'')<>'service_role' then raise exception 'Attachment cleanup is managed by the server'; end if;
 if auth.role()='service_role' then return new; end if;
 if auth.uid()=old.receiver_id and auth.uid()<>old.sender_id then
  if new.body is distinct from old.body or new.edited_at is distinct from old.edited_at or new.deleted_at is distinct from old.deleted_at then
   raise exception 'Only the sender can edit or remove this message';
  end if;
 elsif auth.uid()=old.sender_id then
  if new.read_at is distinct from old.read_at then raise exception 'Only the receiver can mark a message as read'; end if;
  if old.deleted_at is not null and (new.body is distinct from old.body or new.edited_at is distinct from old.edited_at) then
   raise exception 'A removed message cannot be edited';
  end if;
  if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
   raise exception 'A removed message cannot be restored';
  end if;
 else
  raise exception 'Message update is not allowed';
 end if;
 return new;
end; $$;
drop trigger if exists guard_message_update on public.messages;
create trigger guard_message_update before update on public.messages for each row execute function public.guard_message_update();
create index if not exists messages_pair_time on public.messages(sender_id,receiver_id,created_at desc);
create index if not exists messages_receiver_unread on public.messages(receiver_id,read_at,created_at desc);
alter table public.messages add column if not exists reply_to uuid references public.messages(id) on delete set null;
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists deleted_at timestamptz;
alter table public.messages add column if not exists attachment_path text;
alter table public.messages add column if not exists attachment_name text;
alter table public.messages add column if not exists attachment_type text;
alter table public.messages add column if not exists attachment_size bigint;
alter table public.messages add column if not exists attachment_provider text not null default 'supabase';
alter table public.messages add column if not exists attachment_resource_type text;
alter table public.messages add column if not exists attachment_compressed boolean not null default false;
alter table public.messages add column if not exists expires_at timestamptz;
alter table public.messages add column if not exists attachment_deleted_at timestamptz;
alter table public.messages drop constraint if exists messages_attachment_provider_check;
alter table public.messages add constraint messages_attachment_provider_check check (
 attachment_provider in ('supabase','cloudinary') and
 (attachment_path is null or (attachment_provider='cloudinary' and attachment_resource_type='image') or (attachment_provider='supabase' and attachment_resource_type is null)) and
 (not attachment_compressed or (attachment_provider='cloudinary' and attachment_resource_type='image'))
);
alter table public.messages drop constraint if exists messages_attachment_metadata_check;
alter table public.messages add constraint messages_attachment_metadata_check check (
 (attachment_path is null and attachment_name is null and attachment_type is null and attachment_size is null and expires_at is null and not attachment_compressed)
 or
 (attachment_path is not null and attachment_name is not null and attachment_type is not null and attachment_size between 1 and 52428800 and expires_at is not null)
);
create index if not exists messages_expiring_attachments on public.messages(expires_at) where attachment_path is not null;
create or replace function public.set_message_attachment_expiry()
returns trigger language plpgsql set search_path=public as $$
begin
 new.attachment_deleted_at:=null;
 if new.attachment_path is not null then
  if split_part(new.attachment_path,'/',1)<>new.sender_id::text then raise exception 'Attachment path must belong to the sender'; end if;
  if new.attachment_provider='cloudinary' and new.attachment_resource_type<>'image' then raise exception 'Cloudinary chat attachments must be images'; end if;
  new.expires_at:=coalesce(new.created_at,now())+case when new.attachment_provider='cloudinary' and new.attachment_resource_type='image' and new.attachment_compressed then interval '7 days' else interval '24 hours' end;
 elsif new.attachment_name is not null or new.attachment_type is not null or new.attachment_size is not null or new.expires_at is not null then
  raise exception 'Attachment metadata requires an attachment';
 end if;
 return new;
end; $$;
drop trigger if exists set_message_attachment_expiry on public.messages;
create trigger set_message_attachment_expiry before insert on public.messages for each row execute function public.set_message_attachment_expiry();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('chat-attachments','chat-attachments',false,52428800,array[
 'image/jpeg','image/png','image/gif','image/webp','image/heic','image/heif',
 'video/mp4','video/webm','video/quicktime','video/ogg',
 'application/pdf','text/plain','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation',
 'application/msword','application/vnd.ms-excel','application/vnd.ms-powerpoint'
]) on conflict(id) do update set public=false,file_size_limit=52428800,allowed_mime_types=excluded.allowed_mime_types;
create table if not exists public.chat_preferences (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  partner_id uuid not null references public.profiles(id) on delete cascade,
  pinned boolean not null default false,
  muted boolean not null default false,
  archived boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(owner_id,partner_id), check(owner_id<>partner_id)
);
alter table public.chat_preferences add column if not exists nickname text not null default '';
alter table public.chat_preferences add column if not exists theme text not null default 'sage';
alter table public.chat_preferences add column if not exists quiet_start time;
alter table public.chat_preferences add column if not exists quiet_end time;
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check(char_length(emoji)<=8),
  created_at timestamptz not null default now(),
  primary key(message_id,user_id,emoji)
);
create table if not exists public.pinned_messages (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(owner_id,message_id)
);
create table if not exists public.user_blocks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  blocked_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,blocked_user_id), check(user_id<>blocked_user_id)
);
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check(char_length(reason) between 3 and 500),
  created_at timestamptz not null default now(), check(reporter_id<>reported_user_id)
);
create table if not exists public.shared_items (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  partner_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null check(item_type in ('todo','poll')),
  title text not null check(char_length(title) between 1 and 200),
  options jsonb not null default '[]'::jsonb,
  done boolean not null default false,
  ranked boolean not null default false,
  created_at timestamptz not null default now(), check(creator_id<>partner_id)
);
alter table public.shared_items add column if not exists ranked boolean not null default false;
create table if not exists public.shared_votes (
  item_id uuid not null references public.shared_items(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  choice text not null,
  ranking jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key(item_id,user_id)
);
alter table public.shared_votes add column if not exists ranking jsonb not null default '[]'::jsonb;
create table if not exists public.shared_item_events (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.shared_items(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check(event_type in ('created','completed','reopened','voted','ranked')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.pair_journal_entries (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  partner_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(), check(author_id<>partner_id)
);
create table if not exists public.group_rooms (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check(char_length(name) between 2 and 60),
  created_at timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id uuid not null references public.group_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check(role in ('owner','moderator','member')),
  joined_at timestamptz not null default now(),
  primary key(group_id,user_id)
);
alter table public.group_members drop constraint if exists group_members_role_check;
alter table public.group_members add constraint group_members_role_check check(role in ('owner','moderator','member'));
create table if not exists public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_rooms(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  check(inviter_id<>invitee_id)
);
create unique index if not exists one_pending_group_invite on public.group_invites(group_id,invitee_id) where status='pending';
create table if not exists public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists group_messages_room_time on public.group_messages(group_id,created_at desc);
create table if not exists public.group_polls (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_rooms(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(char_length(title) between 1 and 200),
  options jsonb not null check(jsonb_array_length(options)>=2),
  created_at timestamptz not null default now()
);
create table if not exists public.group_poll_votes (
  poll_id uuid not null references public.group_polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  ranking jsonb not null check(jsonb_typeof(ranking)='array'),
  created_at timestamptz not null default now(),
  primary key(poll_id,user_id)
);
create table if not exists public.group_poll_events (
  id bigint generated always as identity primary key,
  poll_id uuid not null references public.group_polls(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check(event_type in ('created','voted')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create or replace function public.log_group_poll_created()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into group_poll_events(poll_id,actor_id,event_type,details) values(new.id,auth.uid(),'created',jsonb_build_object('title',new.title));
 return new;
end; $$;
drop trigger if exists log_group_poll_created on public.group_polls;
create trigger log_group_poll_created after insert on public.group_polls for each row execute function public.log_group_poll_created();
create or replace function public.log_group_poll_vote()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into group_poll_events(poll_id,actor_id,event_type,details) values(new.poll_id,auth.uid(),'voted',jsonb_build_object('ranking',new.ranking));
 return new;
end; $$;
drop trigger if exists log_group_poll_voted on public.group_poll_votes;
create trigger log_group_poll_voted after insert or update on public.group_poll_votes for each row execute function public.log_group_poll_vote();

create or replace function public.create_group_room(group_name text, member_ids uuid[])
returns uuid language plpgsql security definer set search_path=public as $$
declare gid uuid; invited uuid;
begin
 if auth.uid() is null or char_length(trim(group_name)) not between 2 and 60 then raise exception 'Invalid group name'; end if;
 if coalesce(array_length(member_ids,1),0)<1 then raise exception 'Choose at least one friend'; end if;
 foreach invited in array member_ids loop
  if invited=auth.uid() or not exists(select 1 from friendships f where f.status='accepted' and f.user_a=least(auth.uid(),invited) and f.user_b=greatest(auth.uid(),invited)) then
   raise exception 'Groups can include friends only';
  end if;
 end loop;
 insert into group_rooms(creator_id,name) values(auth.uid(),trim(group_name)) returning id into gid;
 insert into group_members(group_id,user_id,role) values(gid,auth.uid(),'owner');
 insert into group_members(group_id,user_id) select gid,distinct_id from (select distinct unnest(member_ids) distinct_id) x;
 return gid;
end; $$;
create or replace function public.is_group_member(room uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.group_members where group_id=room and user_id=auth.uid());
$$;
create or replace function public.is_pair_blocked(a uuid,b uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select (a=auth.uid() or b=auth.uid()) and exists(select 1 from public.user_blocks where (user_id=a and blocked_user_id=b) or (user_id=b and blocked_user_id=a));
$$;
revoke all on function public.is_group_member(uuid) from public;
revoke all on function public.is_pair_blocked(uuid,uuid) from public;
create or replace function public.manage_group_member(room uuid,target uuid,operation text)
returns void language plpgsql security definer set search_path=public as $$
declare actor_group_role text; target_role text; replacement uuid;
begin
 select gm.role into actor_group_role from public.group_members gm where gm.group_id=room and gm.user_id=auth.uid() for update;
 if actor_group_role is null then raise exception 'You are not a group member'; end if;
 if operation='leave' then
  if target<>auth.uid() then raise exception 'You can only leave as yourself'; end if;
  if actor_group_role='owner' then
   select user_id into replacement from group_members where group_id=room and user_id<>auth.uid() order by joined_at limit 1;
   if replacement is not null then update group_members set role='owner' where group_id=room and user_id=replacement; end if;
  end if;
  delete from group_members where group_id=room and user_id=auth.uid();
  if not exists(select 1 from group_members where group_id=room) then delete from group_rooms where id=room; end if;
  return;
 end if;
 if operation in ('promote','demote') then
  if actor_group_role<>'owner' then raise exception 'Only the group owner can change moderator roles'; end if;
  select gm.role into target_role from public.group_members gm where gm.group_id=room and gm.user_id=target for update;
  if operation='promote' and target_role='member' then update public.group_members set role='moderator' where group_id=room and user_id=target;
  elsif operation='demote' and target_role='moderator' then update public.group_members set role='member' where group_id=room and user_id=target;
  else raise exception 'That member role cannot be changed'; end if;
 elsif operation='remove' then
  if actor_group_role not in ('owner','moderator') then raise exception 'Only group managers can remove members'; end if;
  select gm.role into target_role from public.group_members gm where gm.group_id=room and gm.user_id=target for update;
  if target_role is null then raise exception 'That person is not a group member'; end if;
  if target_role='owner' then raise exception 'The owner cannot be removed'; end if;
  if actor_group_role='moderator' and target_role<>'member' then raise exception 'Moderators can remove members, not other moderators'; end if;
  delete from public.group_members where group_id=room and user_id=target;
 else raise exception 'Unknown group operation'; end if;
end; $$;
revoke all on function public.manage_group_member(uuid,uuid,text) from public;
create or replace function public.update_group_name(room uuid,new_name text)
returns void language plpgsql security definer set search_path=public as $$
declare actor_group_role text;
begin
 if char_length(trim(new_name)) not between 2 and 60 then raise exception 'Group names must be 2 to 60 characters'; end if;
 select gm.role into actor_group_role from public.group_members gm where gm.group_id=room and gm.user_id=auth.uid();
 if actor_group_role not in ('owner','moderator') then raise exception 'Only group managers can rename this group'; end if;
 update public.group_rooms set name=trim(new_name) where id=room;
end; $$;
create or replace function public.delete_group_room(room uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from public.group_members gm where gm.group_id=room and gm.user_id=auth.uid() and gm.role='owner') then
  raise exception 'Only the group owner can delete this group';
 end if;
 delete from public.group_rooms where id=room;
end; $$;
revoke all on function public.update_group_name(uuid,text) from public;
revoke all on function public.delete_group_room(uuid) from public;
create or replace function public.send_group_invite(room uuid,target uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare role_now text; invite_id uuid;
begin
 select role into role_now from group_members where group_id=room and user_id=auth.uid();
 if role_now is null or role_now not in ('owner','moderator') then raise exception 'Only group managers can invite members'; end if;
 if not exists(select 1 from friendships f where f.status='accepted' and f.user_a=least(auth.uid(),target) and f.user_b=greatest(auth.uid(),target)) then raise exception 'Invite friends only'; end if;
 if exists(select 1 from group_members where group_id=room and user_id=target) then raise exception 'Already a member'; end if;
 insert into group_invites(group_id,inviter_id,invitee_id) values(room,auth.uid(),target) returning id into invite_id;
 return invite_id;
end; $$;
create or replace function public.respond_group_invite(invite uuid,accept boolean)
returns void language plpgsql security definer set search_path=public as $$
declare i group_invites;
begin
 select * into i from group_invites where id=invite for update;
 if i.id is null or i.invitee_id<>auth.uid() or i.status<>'pending' then raise exception 'Invite is unavailable'; end if;
 update group_invites set status=case when accept then 'accepted' else 'declined' end where id=invite;
 if accept then insert into group_members(group_id,user_id) values(i.group_id,auth.uid()) on conflict do nothing; end if;
end; $$;
create or replace function public.log_shared_item_event()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op='INSERT' then insert into shared_item_events(item_id,actor_id,event_type,details) values(new.id,auth.uid(),'created',jsonb_build_object('title',new.title));
 elsif old.done is distinct from new.done then insert into shared_item_events(item_id,actor_id,event_type,details) values(new.id,auth.uid(),case when new.done then 'completed' else 'reopened' end,jsonb_build_object('title',new.title)); end if;
 return new;
end; $$;
drop trigger if exists log_shared_item_event on public.shared_items;
create trigger log_shared_item_event after insert or update of done on public.shared_items for each row execute function public.log_shared_item_event();
create or replace function public.log_shared_vote_event()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into shared_item_events(item_id,actor_id,event_type,details) values(new.item_id,auth.uid(),case when jsonb_array_length(coalesce(new.ranking,'[]'::jsonb))>0 then 'ranked' else 'voted' end,jsonb_build_object('choice',new.choice,'ranking',new.ranking));
 return new;
end; $$;
drop trigger if exists log_shared_vote_event on public.shared_votes;
create trigger log_shared_vote_event after insert or update on public.shared_votes for each row execute function public.log_shared_vote_event();
create table if not exists public.vibe_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references profiles(id) on delete cascade,
  to_user uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','accepted','denied','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '24 hours',
  check(from_user<>to_user)
);
-- Normalize legacy duplicate pending requests before enforcing one open request per pair.
update public.vibe_requests set status='expired' where status='pending' and expires_at<=now();
with ranked_pending as (
  select id,row_number() over(partition by least(from_user,to_user),greatest(from_user,to_user) order by created_at,id) as rn
  from public.vibe_requests where status='pending'
)
update public.vibe_requests r set status='denied' from ranked_pending d where r.id=d.id and d.rn>1;
create unique index if not exists vibe_requests_one_pending_per_pair
  on public.vibe_requests(least(from_user,to_user),greatest(from_user,to_user)) where status='pending';
create table if not exists public.vibe_matches (
  user_a uuid not null references profiles(id) on delete cascade,
  user_b uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_a,user_b), check(user_a<user_b)
);
create table if not exists public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references profiles(id) on delete cascade,
  callee_id uuid not null references profiles(id) on delete cascade,
  call_type text not null default 'voice' check(call_type in ('voice','video')),
  status text not null default 'ringing' check(status in ('ringing','active','declined','ended','missed','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  check(caller_id<>callee_id)
);
-- Browser push tokens are private to their signed-in account. The push Edge
-- Function reads them with service_role; clients can only manage their own.
create table if not exists public.push_devices (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_devices_user_id on public.push_devices(user_id);
alter table public.voice_calls add column if not exists call_type text not null default 'voice';
alter table public.voice_calls drop constraint if exists voice_calls_call_type_check;
alter table public.voice_calls add constraint voice_calls_call_type_check check(call_type in ('voice','video'));
create index if not exists voice_calls_callee_status on public.voice_calls(callee_id,status,created_at desc);
create index if not exists voice_calls_caller_status on public.voice_calls(caller_id,status,created_at desc);
create table if not exists public.voice_call_signals (
  id bigint generated always as identity primary key,
  call_id uuid not null references public.voice_calls(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  signal_type text not null check(signal_type in ('offer','answer','candidate')),
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists voice_call_signals_call on public.voice_call_signals(call_id,id);
create or replace function public.guard_voice_call_update()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.id is distinct from old.id or new.caller_id is distinct from old.caller_id or new.callee_id is distinct from old.callee_id or new.call_type is distinct from old.call_type or new.created_at is distinct from old.created_at then
  raise exception 'Call identity cannot be changed';
 end if;
 if new.status=old.status then return new; end if;
 if old.status='ringing' and new.status in ('active','declined','ended','missed','failed') then return new; end if;
 if old.status='active' and new.status in ('ended','failed') then return new; end if;
 raise exception 'This call has already ended';
end; $$;
drop trigger if exists voice_call_update_guard on public.voice_calls;
create trigger voice_call_update_guard before update on public.voice_calls for each row execute function public.guard_voice_call_update();
drop function if exists public.create_voice_call(uuid);
create or replace function public.create_voice_call(target uuid, requested_type text default 'voice')
returns uuid language plpgsql security definer set search_path=public as $$
declare call_id uuid; caller uuid:=auth.uid(); first_user uuid; second_user uuid;
begin
 if caller is null or target is null or caller=target then raise exception 'Choose a valid person to call'; end if;
 if requested_type not in ('voice','video') then raise exception 'Choose a valid call type'; end if;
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
create or replace function public.end_voice_call(call_id uuid, final_status text default 'ended')
returns boolean language plpgsql security definer set search_path=public as $$
declare existing_status text; call_caller uuid; call_callee uuid;
begin
 if auth.uid() is null or final_status not in ('declined','ended','missed','failed') then
  raise exception 'Invalid call ending request';
 end if;
 select status,caller_id,callee_id into existing_status,call_caller,call_callee
  from public.voice_calls where id=call_id and (caller_id=auth.uid() or callee_id=auth.uid()) for update;
 if not found then raise exception 'Call not found or access denied'; end if;
 if existing_status in ('declined','ended','missed','failed') then return true; end if;
 if final_status='declined' and call_callee<>auth.uid() then raise exception 'Only the person receiving the call can decline it'; end if;
 if existing_status='active' and final_status in ('missed','declined') then final_status='ended'; end if;
 update public.voice_calls set status=final_status,ended_at=now(),updated_at=now() where id=call_id;
 return true;
end; $$;
revoke all on function public.end_voice_call(uuid,text) from public;
create or replace function public.enforce_one_active_vibe_sync()
returns trigger language plpgsql security definer set search_path=public as $$
declare first_user uuid; second_user uuid;
begin
 first_user=least(new.user_a,new.user_b); second_user=greatest(new.user_a,new.user_b);
 perform pg_advisory_xact_lock(hashtextextended(first_user::text,0));
 perform pg_advisory_xact_lock(hashtextextended(second_user::text,0));
 if exists(select 1 from public.vibe_matches m where m.user_a in (first_user,second_user) or m.user_b in (first_user,second_user)) then
  raise exception 'Each person can have only one active Vibe Sync';
 end if;
 return new;
end; $$;
drop trigger if exists one_active_vibe_sync on public.vibe_matches;
create trigger one_active_vibe_sync before insert on public.vibe_matches for each row execute function public.enforce_one_active_vibe_sync();
create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  player_a uuid not null references profiles(id) on delete cascade,
  player_b uuid not null references profiles(id) on delete cascade,
  game_type text not null check(game_type in ('ludo','math','connect','word','daily','guess','sudoku','memory','skribbl','mostlikely','truth','tictactoe','carrom')),
  state jsonb not null default '{}'::jsonb,
  status text not null default 'waiting' check(status in ('waiting','active','finished')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(player_a<>player_b)
);
alter table public.game_sessions drop constraint if exists game_sessions_game_type_check;
alter table public.game_sessions add constraint game_sessions_game_type_check check(game_type in ('ludo','math','connect','word','daily','guess','sudoku','memory','skribbl','mostlikely','truth','tictactoe','carrom'));
create table if not exists public.game_participants (
  game_id uuid not null references public.game_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'invited' check(status in ('invited','joined','left')),
  created_at timestamptz not null default now(),
  primary key(game_id,user_id)
);
create or replace function public.initialize_ludo_session()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.game_type='ludo' then
  new.state:=jsonb_build_object('players',jsonb_build_array(new.player_a::text,new.player_b::text),'color_order',jsonb_build_array(new.player_a::text,new.player_b::text),'invited_players','[]'::jsonb,'turn_uid',new.player_a::text,'tokens',jsonb_build_object(new.player_a::text,'[-1,-1,-1,-1]'::jsonb,new.player_b::text,'[-1,-1,-1,-1]'::jsonb),'last_roll',null,'roll_uid',null,'six_streak',0,'winner_uid',null,'finished_players','[]'::jsonb,'chat','[]'::jsonb,'capture_bonus',true,'last_event',null);
  new.status:='waiting';
 end if;
 return new;
end; $$;
drop trigger if exists initialize_ludo_session_before_insert on public.game_sessions;
create trigger initialize_ludo_session_before_insert before insert on public.game_sessions for each row execute function public.initialize_ludo_session();
create index if not exists game_participants_user_status on public.game_participants(user_id,status);
create or replace function public.enforce_game_player_limit()
returns trigger language plpgsql security definer set search_path=public as $$
declare cap integer; current_count integer;
begin
  perform 1 from public.game_sessions where id=new.game_id for update;
  select case when game_type='tictactoe' then 2 when game_type in ('ludo','connect','carrom') then 4 else 10 end into cap from public.game_sessions where id=new.game_id;
  if new.status in ('invited','joined') and (tg_op='INSERT' or old.status not in ('invited','joined')) then
    select count(*) into current_count from public.game_participants where game_id=new.game_id and status in ('invited','joined');
    if current_count>=cap then raise exception 'This game is full'; end if;
  end if;
  return new;
end; $$;
drop trigger if exists game_player_limit on public.game_participants;
create trigger game_player_limit before insert or update of status on public.game_participants for each row execute function public.enforce_game_player_limit();
create or replace function public.leave_game_room(room_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare current_state jsonb; next_state jsonb; room_type text; room_status text; room_player_a uuid; room_player_b uuid; member_count integer; left_at timestamptz:=now()+interval '5 seconds'; remaining_players jsonb; remaining_invites jsonb; next_turn text;
begin
 select state,game_type,status,player_a,player_b into current_state,room_type,room_status,room_player_a,room_player_b from public.game_sessions
  where id=room_id and (player_a=auth.uid() or player_b=auth.uid() or exists(select 1 from public.game_participants gp where gp.game_id=id and gp.user_id=auth.uid())) for update;
 if not found then raise exception 'Game room not found'; end if;
 if current_state ? 'room_leave' then return jsonb_build_object('closing',true,'state',current_state); end if;
 if not exists(select 1 from public.game_participants gp where gp.game_id=room_id and gp.user_id=auth.uid() and gp.status in ('joined','invited')) then
  raise exception 'You are no longer in this game room';
 end if;
 member_count:=jsonb_array_length(coalesce(current_state->'players',jsonb_build_array(room_player_a::text,room_player_b::text)));
 update public.game_participants set status='left' where game_id=room_id and user_id=auth.uid() and status in ('joined','invited');
 select coalesce(jsonb_agg(to_jsonb(p.uid) order by p.ordinality),'[]'::jsonb) into remaining_players
  from jsonb_array_elements_text(coalesce(current_state->'players','[]'::jsonb)) with ordinality as p(uid,ordinality) where p.uid<>auth.uid()::text;
 select coalesce(jsonb_agg(to_jsonb(p.uid) order by p.ordinality),'[]'::jsonb) into remaining_invites
  from jsonb_array_elements_text(coalesce(current_state->'invited_players','[]'::jsonb)) with ordinality as p(uid,ordinality) where p.uid<>auth.uid()::text;
 next_state=current_state||jsonb_build_object('players',remaining_players,'invited_players',remaining_invites,'left_players',coalesce(current_state->'left_players','[]'::jsonb)||jsonb_build_array(auth.uid()::text),'updated_by_leave',auth.uid()::text);
 if next_state->>'turn_uid'=auth.uid()::text and jsonb_array_length(remaining_players)>0 then
  select uid into next_turn from jsonb_array_elements_text(remaining_players) with ordinality as p(uid,ordinality) where room_type<>'ludo' or not coalesce(current_state->'finished_players','[]'::jsonb) @> jsonb_build_array(uid) order by ordinality limit 1;
  next_state=jsonb_set(next_state,'{turn_uid}',to_jsonb(coalesce(next_turn,remaining_players->>0)),true);
 end if;
 if room_type='truth' and jsonb_array_length(remaining_players)>=2 then
  if current_state->>'chooser_uid'=auth.uid()::text then
   next_state=jsonb_set(next_state,'{chooser_uid}',to_jsonb(remaining_players->>0),true);
   next_state=jsonb_set(next_state,'{question_picker_uid}',to_jsonb(remaining_players->>1),true);
   next_state=jsonb_set(next_state,'{phase}','"type"'::jsonb,true);
   next_state=jsonb_set(next_state,'{prompt_type}','null'::jsonb,true);
   next_state=jsonb_set(next_state,'{prompt}','null'::jsonb,true);
   next_state=jsonb_set(next_state,'{answer}','null'::jsonb,true);
  elsif current_state->>'question_picker_uid'=auth.uid()::text then
   next_state=jsonb_set(next_state,'{question_picker_uid}',to_jsonb(case when remaining_players->>0=current_state->>'chooser_uid' then remaining_players->>1 else remaining_players->>0 end),true);
  end if;
 end if;
 if member_count<=2 then
  next_state=jsonb_set(next_state,'{room_leave}',jsonb_build_object('user_id',auth.uid()::text,'close_at',left_at),true);
  update public.game_sessions set state=next_state,updated_at=now() where id=room_id;
  return jsonb_build_object('closing',true,'close_at',left_at,'state',next_state,'room_type',room_type,'room_status',room_status);
 end if;
 update public.game_sessions set state=next_state,updated_at=now() where id=room_id;
 return jsonb_build_object('closing',false,'state',next_state,'room_type',room_type,'room_status',room_status);
end; $$;
revoke all on function public.leave_game_room(uuid) from public;
create or replace function public.close_left_game_room(room_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare current_state jsonb; close_time timestamptz;
begin
 select state into current_state from public.game_sessions where id=room_id
  and (player_a=auth.uid() or player_b=auth.uid() or exists(select 1 from public.game_participants gp where gp.game_id=id and gp.user_id=auth.uid())) for update;
 if not found then return true; end if;
 if not (current_state ? 'room_leave') then return false; end if;
 close_time=(current_state#>>'{room_leave,close_at}')::timestamptz;
 if close_time>now() then return false; end if;
 delete from public.game_sessions where id=room_id;
 return true;
end; $$;
revoke all on function public.close_left_game_room(uuid) from public;

/* Server-authoritative Ludo helpers and actions. Client state writes are blocked by RLS below. */
create or replace function public.ludo_move_is_legal(p_state jsonb,p_players jsonb,p_uid uuid,p_token_index integer,p_roll integer)
returns boolean language plpgsql immutable set search_path=public as $$
declare color_index integer; progress integer; destination integer; target_index integer; other_uid uuid; other_index integer; other_progress integer; token_index integer; enemy_count integer:=0; color_order jsonb;
begin
 if p_token_index is null or p_token_index not between 0 and 3 or p_roll is null or p_roll not between 1 and 6 then return false; end if;
 color_order:=coalesce(p_state->'color_order',p_players);
 select ordinality-1 into color_index from jsonb_array_elements_text(color_order) with ordinality as p(uid,ordinality) where p.uid=p_uid::text;
 if color_index is null then return false; end if;
 progress:=coalesce((p_state#>>array['tokens',p_uid::text,p_token_index::text])::integer,-1);
 if progress=-1 then if p_roll<>6 then return false; end if;destination:=0;
 elsif progress>=57 then return false;
 else destination:=progress+p_roll;if destination>57 then return false;end if;end if;
 if destination>=52 then return true; end if;
 target_index:=(color_index*13+destination)%52;
 for other_uid in select uid::uuid from jsonb_array_elements_text(p_players) as p(uid) where uid<>p_uid::text loop
  select ordinality-1 into other_index from jsonb_array_elements_text(color_order) with ordinality as p(uid,ordinality) where p.uid=other_uid::text;
  for token_index in 0..3 loop
   other_progress:=coalesce((p_state#>>array['tokens',other_uid::text,token_index::text])::integer,-1);
   if other_progress>=0 and other_progress<52 and (other_index*13+other_progress)%52=target_index then enemy_count:=enemy_count+1;end if;
  end loop;
 end loop;
 return enemy_count<2;
end; $$;
revoke all on function public.ludo_move_is_legal(jsonb,jsonb,uuid,integer,integer) from public;

create or replace function public.ludo_next_turn(p_players jsonb,p_current uuid,p_finished jsonb)
returns uuid language plpgsql immutable set search_path=public as $$
declare current_index integer; player_count integer; step integer; candidate text;
begin
 player_count:=jsonb_array_length(p_players);
 select ordinality-1 into current_index from jsonb_array_elements_text(p_players) with ordinality as p(uid,ordinality) where p.uid=p_current::text;
 if player_count=0 or current_index is null then return null;end if;
 for step in 1..player_count loop
  candidate:=p_players->>((current_index+step)%player_count);
  if not (coalesce(p_finished,'[]'::jsonb) @> jsonb_build_array(candidate)) then return candidate::uuid;end if;
 end loop;
 return null;
end; $$;
revoke all on function public.ludo_next_turn(jsonb,uuid,jsonb) from public;

create or replace function public.ludo_join_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare room public.game_sessions%rowtype; next_state jsonb; players jsonb; color_order jsonb; invited jsonb; tokens jsonb; inviter uuid; vacant_color integer;
begin
 select * into room from public.game_sessions where id=p_room_id for update;
 if not found or room.game_type<>'ludo' then raise exception 'Ludo room not found';end if;
 if room.status='waiting' and room.player_b<>auth.uid() then raise exception 'Wait for the invited player to join';end if;
 if room.status='active' and not (coalesce(room.state->'players','[]'::jsonb) @> jsonb_build_array(auth.uid()::text)) and not (coalesce(room.state->'invited_players','[]'::jsonb) @> jsonb_build_array(auth.uid()::text)) and not exists(select 1 from public.game_participants gp where gp.game_id=p_room_id and gp.user_id=auth.uid() and gp.status='invited') then raise exception 'You are not invited to this Ludo room';end if;
 if room.status not in ('waiting','active') then raise exception 'This Ludo game has finished';end if;
 players:=coalesce(room.state->'players',jsonb_build_array(room.player_a::text,room.player_b::text));color_order:=coalesce(room.state->'color_order',players);
 if not (players @> jsonb_build_array(auth.uid()::text)) and jsonb_array_length(players)>=4 then raise exception 'This Ludo game is full';end if;
 if not (players @> jsonb_build_array(auth.uid()::text)) then players:=players||jsonb_build_array(auth.uid()::text);end if;
 if not (color_order @> jsonb_build_array(auth.uid()::text)) then
  select ordinality-1 into vacant_color from jsonb_array_elements_text(color_order) with ordinality as c(uid,ordinality) where not (players @> jsonb_build_array(uid)) and not (coalesce(room.state->'invited_players','[]'::jsonb) @> jsonb_build_array(uid)) order by ordinality limit 1;
  if vacant_color is null then color_order:=color_order||jsonb_build_array(auth.uid()::text);else color_order:=jsonb_set(color_order,array[vacant_color::text],to_jsonb(auth.uid()::text),true);end if;
 end if;
 invited:=coalesce(room.state->'invited_players','[]'::jsonb);
 select coalesce(jsonb_agg(value),'[]'::jsonb) into invited from jsonb_array_elements_text(invited) where value<>auth.uid()::text;
 tokens:=coalesce(room.state->'tokens','{}'::jsonb);
 if not (tokens ? auth.uid()::text) then tokens:=tokens||jsonb_build_object(auth.uid()::text,'[-1,-1,-1,-1]'::jsonb);end if;
 select invited_by into inviter from public.game_participants where game_id=p_room_id and user_id=auth.uid();
 if inviter is null then inviter:=room.player_a;end if;
 insert into public.game_participants(game_id,user_id,invited_by,status) values(p_room_id,auth.uid(),inviter,'joined')
 on conflict(game_id,user_id) do update set status='joined';
 next_state:=room.state||jsonb_build_object('players',players,'color_order',color_order,'invited_players',invited,'tokens',tokens,'turn_uid',coalesce(room.state->>'turn_uid',room.player_a::text));
 update public.game_sessions set state=next_state,status='active',updated_at=now() where id=p_room_id;
 return jsonb_build_object('state',next_state,'status','active');
end; $$;
revoke all on function public.ludo_join_room(uuid) from public;

create or replace function public.ludo_invite_player(p_room_id uuid,p_target uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare room public.game_sessions%rowtype; next_state jsonb; players jsonb; invited jsonb; member_count integer;
begin
 select * into room from public.game_sessions where id=p_room_id for update;
 if not found or room.game_type<>'ludo' or room.status<>'active' then raise exception 'This Ludo room is not accepting invitations';end if;
 players:=coalesce(room.state->'players','[]'::jsonb);invited:=coalesce(room.state->'invited_players','[]'::jsonb);
 if not (players @> jsonb_build_array(auth.uid()::text)) then raise exception 'Join the game before inviting players';end if;
 if p_target=auth.uid() or players @> jsonb_build_array(p_target::text) or invited @> jsonb_build_array(p_target::text) then raise exception 'That player is already in or invited to this game';end if;
 member_count:=jsonb_array_length(players)+jsonb_array_length(invited);if member_count>=4 then raise exception 'This Ludo game is full';end if;
 if not (exists(select 1 from public.friendships f where f.status='accepted' and f.user_a=least(auth.uid(),p_target) and f.user_b=greatest(auth.uid(),p_target)) or exists(select 1 from public.vibe_matches vm where vm.user_a=least(auth.uid(),p_target) and vm.user_b=greatest(auth.uid(),p_target))) then raise exception 'You can invite only a friend or your Vibe match';end if;
 insert into public.game_participants(game_id,user_id,invited_by,status) values(p_room_id,p_target,auth.uid(),'invited');
 next_state:=room.state||jsonb_build_object('invited_players',invited||jsonb_build_array(p_target::text));
 update public.game_sessions set state=next_state,updated_at=now() where id=p_room_id;
 return jsonb_build_object('state',next_state,'status',room.status);
end; $$;
revoke all on function public.ludo_invite_player(uuid,uuid) from public;

create or replace function public.ludo_game_action(p_room_id uuid,p_action text,p_token_index integer default null,p_message text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare room public.game_sessions%rowtype; s jsonb; players jsonb; color_order jsonb; finished jsonb; tokens jsonb; mine jsonb; theirs jsonb; uid uuid:=auth.uid(); roll integer; streak integer; progress integer; destination integer; target_index integer; color_index integer; other_uid uuid; other_index integer; token_index integer; other_progress integer; captures integer:=0; won boolean:=false; active_finish_count integer:=0; next_uid uuid; next_status text; msg text; chat_log jsonb;
begin
 select * into room from public.game_sessions where id=p_room_id for update;
 if not found or room.game_type<>'ludo' or (room.status<>'active' and not (room.status='finished' and p_action='chat')) then raise exception 'Ludo game is not active';end if;
 s:=room.state;players:=coalesce(s->'players','[]'::jsonb);color_order:=coalesce(s->'color_order',players);finished:=coalesce(s->'finished_players','[]'::jsonb);
 if not (players @> jsonb_build_array(uid::text)) then raise exception 'You are not seated in this Ludo game';end if;
 if p_action='chat' then
  msg:=left(btrim(coalesce(p_message,'')),300);if msg='' then raise exception 'Write a message first';end if;
  chat_log:=coalesce(s->'chat','[]'::jsonb)||jsonb_build_array(jsonb_build_object('uid',uid::text,'text',msg,'at',now()));
  select coalesce(jsonb_agg(x.item order by x.n),'[]'::jsonb) into chat_log from (select value as item,ordinality as n from jsonb_array_elements(chat_log) with ordinality where ordinality>greatest(0,jsonb_array_length(chat_log)-100)) x;
  s:=jsonb_set(s,'{chat}',chat_log,true);
 elsif p_action='roll' then
  if coalesce(s->>'turn_uid','')<>uid::text or s->>'roll_uid' is not null then raise exception 'It is not your turn to roll';end if;
  roll:=(floor(random()*6)+1)::integer;streak:=coalesce((s->>'six_streak')::integer,0);
  if roll=6 and streak>=2 then
   next_uid:=public.ludo_next_turn(players,uid,finished);s:=s||jsonb_build_object('last_roll',roll,'roll_uid',null,'six_streak',0,'turn_uid',next_uid::text,'last_event','Three sixes in a row — turn forfeited.');
  elsif not exists(select 1 from generate_series(0,3) as moves(token_index) where public.ludo_move_is_legal(s,players,uid,moves.token_index,roll)) then
   streak:=case when roll=6 then streak+1 else 0 end;
   if roll=6 then s:=s||jsonb_build_object('last_roll',roll,'roll_uid',null,'six_streak',streak,'last_event','No token can use that six. Roll again.');
   else next_uid:=public.ludo_next_turn(players,uid,finished);s:=s||jsonb_build_object('last_roll',roll,'roll_uid',null,'six_streak',0,'turn_uid',next_uid::text,'last_event','No legal move. Turn passes.');end if;
  else
   streak:=case when roll=6 then streak+1 else 0 end;s:=s||jsonb_build_object('last_roll',roll,'roll_uid',uid::text,'six_streak',streak,'last_event','Choose one of your highlighted tokens.');
  end if;
 elsif p_action='move' then
  if coalesce(s->>'turn_uid','')<>uid::text or coalesce(s->>'roll_uid','')<>uid::text then raise exception 'Roll before moving a token';end if;
  roll:=(s->>'last_roll')::integer;if not public.ludo_move_is_legal(s,players,uid,p_token_index,roll) then raise exception 'That token move is not legal';end if;
  select ordinality-1 into color_index from jsonb_array_elements_text(color_order) with ordinality as p(value,ordinality) where p.value=uid::text;
  progress:=coalesce((s#>>array['tokens',uid::text,p_token_index::text])::integer,-1);destination:=case when progress=-1 then 0 else progress+roll end;
  tokens:=coalesce(s->'tokens','{}'::jsonb);mine:=coalesce(tokens->uid::text,'[-1,-1,-1,-1]'::jsonb);mine:=jsonb_set(mine,array[p_token_index::text],to_jsonb(destination),true);tokens:=jsonb_set(tokens,array[uid::text],mine,true);
  if destination<52 then
   target_index:=(color_index*13+destination)%52;
   if target_index<>all(array[0,8,13,26,34,39]) then
    for other_uid in select value::uuid from jsonb_array_elements_text(players) where value<>uid::text loop
     select ordinality-1 into other_index from jsonb_array_elements_text(color_order) with ordinality as p(value,ordinality) where p.value=other_uid::text;
     theirs:=coalesce(tokens->other_uid::text,'[-1,-1,-1,-1]'::jsonb);
     for token_index in 0..3 loop
      other_progress:=coalesce((s#>>array['tokens',other_uid::text,token_index::text])::integer,-1);
      if other_progress>=0 and other_progress<52 and (other_index*13+other_progress)%52=target_index then theirs:=jsonb_set(theirs,array[token_index::text],to_jsonb(-1),true);captures:=captures+1;end if;
     end loop;
     tokens:=jsonb_set(tokens,array[other_uid::text],theirs,true);
    end loop;
   end if;
  end if;
  s:=jsonb_set(s,'{tokens}',tokens,true);mine:=tokens->uid::text;
  select count(*)=4 into won from jsonb_array_elements_text(mine) as t(value) where value='57';
  if won and not finished @> jsonb_build_array(uid::text) then finished:=finished||jsonb_build_array(uid::text);end if;
  select count(*) into active_finish_count from jsonb_array_elements_text(finished) as f(value) where players @> jsonb_build_array(f.value);
  next_status:=case when active_finish_count>=jsonb_array_length(players) then 'finished' else 'active' end;
  if next_status='finished' then next_uid:=null;else
   if won then next_uid:=public.ludo_next_turn(players,uid,finished);
   elsif roll=6 or (captures>0 and coalesce((s->>'capture_bonus')::boolean,true)) then next_uid:=uid;
   else next_uid:=public.ludo_next_turn(players,uid,finished);end if;
  end if;
  msg:=case when won then format('%s finished in %s place!',(select coalesce(display_name,'Player') from public.profiles where id=uid),jsonb_array_length(finished)) when captures>0 then format('Captured %s token%s. %s',(captures,case when captures=1 then '' else 's' end,case when roll=6 or coalesce((s->>'capture_bonus')::boolean,true) then 'Roll again!' else '' end)) when roll=6 then 'Six! Roll again.' else 'Token moved.' end;
  s:=s||jsonb_build_object('finished_players',finished,'winner_uid',case when jsonb_array_length(finished)>0 then finished->>0 else null end,'turn_uid',next_uid,'roll_uid',null,'six_streak',case when roll=6 and not won then coalesce((s->>'six_streak')::integer,1) else 0 end,'last_event',msg);
 else raise exception 'Unknown Ludo action';
 end if;
 if p_action='chat' then next_status:=room.status;elsif p_action='roll' then next_status:='active';end if;
 update public.game_sessions set state=s,status=next_status,updated_at=now() where id=p_room_id;
 return jsonb_build_object('state',s,'status',next_status);
end; $$;
revoke all on function public.ludo_game_action(uuid,text,integer,text) from public;

create or replace function public.ludo_rematch(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare room public.game_sessions%rowtype; players jsonb; tokens jsonb; next_state jsonb; uid text; clean_players jsonb;
begin
 select * into room from public.game_sessions where id=p_room_id for update;
 if not found or room.game_type<>'ludo' or room.status<>'finished' then raise exception 'This Ludo game is not finished';end if;
 players:=coalesce(room.state->'players','[]'::jsonb);if not (players @> jsonb_build_array(auth.uid()::text)) then raise exception 'You are not seated in this game';end if;
 select coalesce(jsonb_agg(value),'[]'::jsonb) into clean_players from jsonb_array_elements_text(players) where not coalesce(room.state->'left_players','[]'::jsonb) @> jsonb_build_array(value);
 tokens:='{}'::jsonb;for uid in select value from jsonb_array_elements_text(clean_players) loop tokens:=tokens||jsonb_build_object(uid,'[-1,-1,-1,-1]'::jsonb);end loop;
 next_state:=room.state||jsonb_build_object('players',clean_players,'color_order',clean_players,'invited_players','[]'::jsonb,'turn_uid',clean_players->>0,'tokens',tokens,'last_roll',null,'roll_uid',null,'six_streak',0,'winner_uid',null,'finished_players','[]'::jsonb,'chat','[]'::jsonb,'last_event',null,'room_leave',null,'left_players','[]'::jsonb);
 update public.game_sessions set state=next_state,status='active',updated_at=now() where id=p_room_id;
 return jsonb_build_object('state',next_state,'status','active');
end; $$;
revoke all on function public.ludo_rematch(uuid) from public;

create table if not exists public.game_events (
  id bigint generated always as identity primary key,
  game_id uuid not null references game_sessions(id) on delete cascade,
  player_id uuid not null references profiles(id) on delete cascade,
  event jsonb not null,
  created_at timestamptz not null default now()
);

create or replace function public.expire_social_requests()
returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 update friend_requests set status='expired' where status='pending' and expires_at<=now(); get diagnostics n=row_count;
 update vibe_requests set status='expired' where status='pending' and expires_at<=now();
 return n;
end; $$;
-- Schedule automatic expiry (enable pg_cron in Supabase first):
-- select cron.schedule('expire-vibesync-requests','*/10 * * * *','select public.expire_social_requests()');

create or replace function public.create_friend_request(target uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare rid uuid;
begin
 if auth.uid() is null or auth.uid()=target then raise exception 'Invalid request'; end if;
 if exists(select 1 from friendships f where f.status='accepted' and f.user_a=least(auth.uid(),target) and f.user_b=greatest(auth.uid(),target)) then raise exception 'You are already friends'; end if;
 update friend_requests set status='expired' where least(from_user,to_user)=least(auth.uid(),target) and greatest(from_user,to_user)=greatest(auth.uid(),target) and status='pending' and expires_at<=now();
 if exists(select 1 from friend_requests where least(from_user,to_user)=least(auth.uid(),target) and greatest(from_user,to_user)=greatest(auth.uid(),target) and status='pending') then raise exception 'A friend request is already pending between you. Respond to it or cancel it before sending another.'; end if;
 insert into friend_requests(from_user,to_user) values(auth.uid(),target) returning id into rid;
 return rid;
exception when unique_violation then
 raise exception 'A friend request is already pending. Cancel it before sending another.';
end; $$;
create or replace function public.cancel_friend_request(request_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
 update friend_requests set status='cancelled'
 where id=request_id and from_user=auth.uid() and status='pending';
 if not found then raise exception 'Pending friend request not found'; end if;
end; $$;
create or replace function public.respond_friend_request(request_id uuid,accept boolean)
returns void language plpgsql security definer set search_path=public as $$
declare r friend_requests;
begin
 select * into r from friend_requests where id=request_id for update;
 if r.id is null or r.to_user<>auth.uid() or r.status<>'pending' then raise exception 'Request unavailable'; end if;
 if r.expires_at<=now() then update friend_requests set status='expired' where id=request_id; raise exception 'Request expired'; end if;
 update friend_requests set status=case when accept then 'accepted' else 'denied' end where id=request_id;
 if accept then insert into friendships(user_a,user_b) values(least(r.from_user,r.to_user),greatest(r.from_user,r.to_user)) on conflict do nothing; end if;
end; $$;
create or replace function public.create_vibe_request(target uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare rid uuid; n bigint; target_name text; paired_user uuid; existing_request vibe_requests;
begin
 if auth.uid() is null or auth.uid()=target then raise exception 'Invalid request'; end if;
 select display_name into target_name from profiles where id=target;
 if target_name is null then raise exception 'User not found'; end if;
 perform pg_advisory_xact_lock(hashtextextended(least(auth.uid(),target)::text||':'||greatest(auth.uid(),target)::text,0));
 update vibe_requests set status='expired' where status='pending' and expires_at<=now()
   and least(from_user,to_user)=least(auth.uid(),target) and greatest(from_user,to_user)=greatest(auth.uid(),target);
 select case when user_a=target then user_b else user_a end into paired_user
   from vibe_matches where user_a=target or user_b=target limit 1;
 if paired_user is not null then
   if paired_user=auth.uid() then raise exception 'You already have a Vibe Sync with %',target_name; end if;
   raise exception '%''s vibe is already matched with someone else',target_name;
 end if;
 if exists(select 1 from vibe_matches where user_a=auth.uid() or user_b=auth.uid()) then
   raise exception 'You already have an active Vibe Sync';
 end if;
 select * into existing_request from vibe_requests
   where status='pending' and least(from_user,to_user)=least(auth.uid(),target)
     and greatest(from_user,to_user)=greatest(auth.uid(),target) limit 1;
 if existing_request.id is not null then
   if existing_request.from_user=auth.uid() then raise exception 'You already sent a Match Vibe request to %',target_name; end if;
   raise exception '% already sent you a Match Vibe request',target_name;
 end if;
 select count(*) into n from messages where (sender_id=auth.uid() and receiver_id=target) or (sender_id=target and receiver_id=auth.uid());
 if n<50 then raise exception 'At least 50 messages are required'; end if;
 insert into vibe_requests(from_user,to_user) values(auth.uid(),target) returning id into rid;
 return rid;
exception when unique_violation then
 raise exception 'A Match Vibe request is already pending between you.';
end; $$;
create or replace function public.respond_vibe_request(request_id uuid,accept boolean)
returns void language plpgsql security definer set search_path=public as $$
declare r vibe_requests;
begin
 select * into r from vibe_requests where id=request_id for update;
 if r.id is null or r.to_user<>auth.uid() or r.status<>'pending' then raise exception 'Request unavailable'; end if;
 if r.expires_at<=now() then update vibe_requests set status='expired' where id=request_id; raise exception 'Request expired'; end if;
 if accept and exists(select 1 from vibe_matches where (user_a in (r.from_user,r.to_user) or user_b in (r.from_user,r.to_user)) and not (user_a=least(r.from_user,r.to_user) and user_b=greatest(r.from_user,r.to_user))) then raise exception 'One of you already has an active Vibe Sync'; end if;
 update vibe_requests set status=case when accept then 'accepted' else 'denied' end where id=request_id;
 if accept and not exists(select 1 from vibe_matches where user_a=least(r.from_user,r.to_user) and user_b=greatest(r.from_user,r.to_user)) then insert into vibe_matches(user_a,user_b) values(least(r.from_user,r.to_user),greatest(r.from_user,r.to_user)); end if;
end; $$;

alter table profiles enable row level security;
alter table friend_requests enable row level security;
alter table friendships enable row level security;
alter table messages enable row level security;
alter table vibe_requests enable row level security;
alter table vibe_matches enable row level security;
alter table voice_calls enable row level security;
alter table public.push_devices enable row level security;
alter table voice_call_signals enable row level security;
alter table game_sessions enable row level security;
alter table game_participants enable row level security;
alter table game_events enable row level security;
alter table chat_preferences enable row level security;
alter table message_reactions enable row level security;
alter table pinned_messages enable row level security;
alter table user_blocks enable row level security;
alter table user_reports enable row level security;
alter table shared_items enable row level security;
alter table shared_votes enable row level security;
alter table shared_item_events enable row level security;
alter table pair_journal_entries enable row level security;
alter table group_rooms enable row level security;
alter table group_members enable row level security;
alter table group_messages enable row level security;
alter table group_invites enable row level security;
alter table group_polls enable row level security;
alter table group_poll_votes enable row level security;
alter table group_poll_events enable row level security;
drop policy if exists profile_read on profiles; create policy profile_read on profiles for select to authenticated using(true);
drop policy if exists profile_insert on profiles; create policy profile_insert on profiles for insert to authenticated with check(id=auth.uid());
drop policy if exists profile_update on profiles; create policy profile_update on profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
drop policy if exists req_read on friend_requests; create policy req_read on friend_requests for select to authenticated using(from_user=auth.uid() or to_user=auth.uid());
drop policy if exists req_insert on friend_requests; create policy req_insert on friend_requests for insert to authenticated with check(from_user=auth.uid());
drop policy if exists req_update on friend_requests; create policy req_update on friend_requests for update to authenticated using(from_user=auth.uid() or to_user=auth.uid()) with check(from_user=auth.uid() or to_user=auth.uid());
drop policy if exists friends_read on friendships; create policy friends_read on friendships for select to authenticated using(user_a=auth.uid() or user_b=auth.uid());
drop policy if exists friends_remove on friendships; create policy friends_remove on friendships for delete to authenticated using(user_a=auth.uid() or user_b=auth.uid());
drop policy if exists messages_read on messages; create policy messages_read on messages for select to authenticated using(sender_id=auth.uid() or receiver_id=auth.uid());
drop policy if exists push_devices_own on public.push_devices;
create policy push_devices_own on public.push_devices for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists messages_insert on messages; create policy messages_insert on messages for insert to authenticated with check(sender_id=auth.uid());
drop policy if exists chat_attachments_upload_own on storage.objects;
create policy chat_attachments_upload_own on storage.objects for insert to authenticated with check(bucket_id='chat-attachments' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists chat_attachments_read_chat on storage.objects;
create policy chat_attachments_read_chat on storage.objects for select to authenticated using(bucket_id='chat-attachments' and exists(select 1 from public.messages m where m.attachment_path=name and (storage.foldername(name))[1]=m.sender_id::text and m.expires_at>now() and m.deleted_at is null and (m.sender_id=auth.uid() or m.receiver_id=auth.uid())));
drop policy if exists chat_attachments_delete_own on storage.objects;
create policy chat_attachments_delete_own on storage.objects for delete to authenticated using(bucket_id='chat-attachments' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists messages_mark_read on messages; create policy messages_mark_read on messages for update to authenticated using(receiver_id=auth.uid()) with check(receiver_id=auth.uid());
drop policy if exists messages_edit_own on messages; create policy messages_edit_own on messages for update to authenticated using(sender_id=auth.uid()) with check(sender_id=auth.uid());
drop policy if exists vibe_read on vibe_requests; create policy vibe_read on vibe_requests for select to authenticated using(from_user=auth.uid() or to_user=auth.uid());
drop policy if exists vibe_insert on vibe_requests;
drop policy if exists vibe_update on vibe_requests;
drop policy if exists match_read on vibe_matches; create policy match_read on vibe_matches for select to authenticated using(user_a=auth.uid() or user_b=auth.uid());
drop policy if exists match_break on vibe_matches; create policy match_break on vibe_matches for delete to authenticated using(user_a=auth.uid() or user_b=auth.uid());
drop policy if exists voice_call_read on voice_calls; create policy voice_call_read on voice_calls for select to authenticated using(caller_id=auth.uid() or callee_id=auth.uid());
drop policy if exists voice_call_update on voice_calls; create policy voice_call_update on voice_calls for update to authenticated using(caller_id=auth.uid() or callee_id=auth.uid()) with check(caller_id=auth.uid() or callee_id=auth.uid());
drop policy if exists voice_signal_read on voice_call_signals; create policy voice_signal_read on voice_call_signals for select to authenticated using(exists(select 1 from voice_calls c where c.id=call_id and (c.caller_id=auth.uid() or c.callee_id=auth.uid())));
drop policy if exists voice_signal_insert on voice_call_signals; create policy voice_signal_insert on voice_call_signals for insert to authenticated with check(sender_id=auth.uid() and exists(select 1 from voice_calls c where c.id=call_id and c.status='active' and (c.caller_id=auth.uid() or c.callee_id=auth.uid())));
drop policy if exists voice_signal_delete on voice_call_signals; create policy voice_signal_delete on voice_call_signals for delete to authenticated using(exists(select 1 from voice_calls c where c.id=call_id and (c.caller_id=auth.uid() or c.callee_id=auth.uid())));
drop policy if exists game_read on game_sessions; create policy game_read on game_sessions for select to authenticated using(player_a=auth.uid() or player_b=auth.uid() or exists(select 1 from game_participants gp where gp.game_id=id and gp.user_id=auth.uid()));
drop policy if exists game_insert on game_sessions; create policy game_insert on game_sessions for insert to authenticated with check(player_a=auth.uid());
drop policy if exists game_update on game_sessions; create policy game_update on game_sessions for update to authenticated using(game_type<>'ludo' and (player_a=auth.uid() or player_b=auth.uid() or exists(select 1 from game_participants gp where gp.game_id=id and gp.user_id=auth.uid() and gp.status='joined'))) with check(game_type<>'ludo' and (player_a=auth.uid() or player_b=auth.uid() or exists(select 1 from game_participants gp where gp.game_id=id and gp.user_id=auth.uid() and gp.status='joined')));
drop policy if exists game_participant_read on game_participants; create policy game_participant_read on game_participants for select to authenticated using(user_id=auth.uid() or invited_by=auth.uid());
drop policy if exists game_participant_self_insert on game_participants; create policy game_participant_self_insert on game_participants for insert to authenticated with check(user_id=auth.uid() and invited_by=auth.uid() and status='joined' and exists(select 1 from game_sessions gs where gs.id=game_id and gs.player_a=auth.uid()));
drop policy if exists game_participant_invite on game_participants; create policy game_participant_invite on game_participants for insert to authenticated with check(invited_by=auth.uid() and status='invited' and exists(select 1 from game_sessions gs where gs.id=game_id and gs.state->'players' @> jsonb_build_array(auth.uid()::text) and (gs.player_a=auth.uid() or exists(select 1 from game_participants self where self.game_id=gs.id and self.user_id=auth.uid() and self.status='joined'))) and (exists(select 1 from friendships f where f.status='accepted' and f.user_a=least(auth.uid(),user_id) and f.user_b=greatest(auth.uid(),user_id)) or exists(select 1 from vibe_matches vm where vm.user_a=least(auth.uid(),user_id) and vm.user_b=greatest(auth.uid(),user_id))));
drop policy if exists game_participant_accept on game_participants; create policy game_participant_accept on game_participants for update to authenticated using(user_id=auth.uid() and status='invited') with check(user_id=auth.uid() and status in ('joined','left'));
drop policy if exists event_read on game_events; create policy event_read on game_events for select to authenticated using(exists(select 1 from game_sessions g where g.id=game_id and (g.player_a=auth.uid() or g.player_b=auth.uid())));
drop policy if exists event_insert on game_events; create policy event_insert on game_events for insert to authenticated with check(player_id=auth.uid() and exists(select 1 from game_sessions g where g.id=game_id and (g.player_a=auth.uid() or g.player_b=auth.uid())));
drop policy if exists chat_pref_owner on chat_preferences; create policy chat_pref_owner on chat_preferences for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
drop policy if exists reaction_chat_read on message_reactions; create policy reaction_chat_read on message_reactions for select to authenticated using(exists(select 1 from messages m where m.id=message_id and (m.sender_id=auth.uid() or m.receiver_id=auth.uid())));
drop policy if exists reaction_self_write on message_reactions; create policy reaction_self_write on message_reactions for all to authenticated using(user_id=auth.uid() and exists(select 1 from messages m where m.id=message_id and (m.sender_id=auth.uid() or m.receiver_id=auth.uid()))) with check(user_id=auth.uid() and exists(select 1 from messages m where m.id=message_id and (m.sender_id=auth.uid() or m.receiver_id=auth.uid())));
drop policy if exists pin_self on pinned_messages; create policy pin_self on pinned_messages for all to authenticated using(owner_id=auth.uid() and exists(select 1 from messages m where m.id=message_id and (m.sender_id=auth.uid() or m.receiver_id=auth.uid()))) with check(owner_id=auth.uid() and exists(select 1 from messages m where m.id=message_id and (m.sender_id=auth.uid() or m.receiver_id=auth.uid())));
drop policy if exists blocks_self on user_blocks; create policy blocks_self on user_blocks for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists blocks_participant_read on user_blocks; create policy blocks_participant_read on user_blocks for select to authenticated using(user_id=auth.uid() or blocked_user_id=auth.uid());
drop policy if exists reports_read_self on user_reports; create policy reports_read_self on user_reports for select to authenticated using(reporter_id=auth.uid());
drop policy if exists reports_insert_self on user_reports; create policy reports_insert_self on user_reports for insert to authenticated with check(reporter_id=auth.uid());
drop policy if exists shared_items_read on shared_items; create policy shared_items_read on shared_items for select to authenticated using(creator_id=auth.uid() or partner_id=auth.uid());
drop policy if exists shared_items_insert on shared_items; create policy shared_items_insert on shared_items for insert to authenticated with check(creator_id=auth.uid());
drop policy if exists shared_items_update on shared_items; create policy shared_items_update on shared_items for update to authenticated using(creator_id=auth.uid() or partner_id=auth.uid()) with check(creator_id=auth.uid() or partner_id=auth.uid());
drop policy if exists shared_votes_read on shared_votes; create policy shared_votes_read on shared_votes for select to authenticated using(exists(select 1 from shared_items i where i.id=item_id and (i.creator_id=auth.uid() or i.partner_id=auth.uid())));
drop policy if exists shared_votes_self on shared_votes; create policy shared_votes_self on shared_votes for all to authenticated using(user_id=auth.uid() and exists(select 1 from shared_items i where i.id=item_id and (i.creator_id=auth.uid() or i.partner_id=auth.uid()))) with check(user_id=auth.uid() and exists(select 1 from shared_items i where i.id=item_id and (i.creator_id=auth.uid() or i.partner_id=auth.uid())));
drop policy if exists shared_events_read on shared_item_events; create policy shared_events_read on shared_item_events for select to authenticated using(exists(select 1 from shared_items i where i.id=item_id and (i.creator_id=auth.uid() or i.partner_id=auth.uid())));
drop policy if exists journal_read on pair_journal_entries; create policy journal_read on pair_journal_entries for select to authenticated using(author_id=auth.uid() or partner_id=auth.uid());
drop policy if exists journal_insert on pair_journal_entries; create policy journal_insert on pair_journal_entries for insert to authenticated with check(author_id=auth.uid() and (exists(select 1 from messages m where (m.sender_id=auth.uid() and m.receiver_id=partner_id) or (m.sender_id=partner_id and m.receiver_id=auth.uid())) or exists(select 1 from friendships f where f.status='accepted' and f.user_a=least(auth.uid(),partner_id) and f.user_b=greatest(auth.uid(),partner_id))));
drop policy if exists group_rooms_read on group_rooms; create policy group_rooms_read on group_rooms for select to authenticated using(public.is_group_member(id));
drop policy if exists invite_room_read on group_rooms; create policy invite_room_read on group_rooms for select to authenticated using(exists(select 1 from group_invites gi where gi.group_id=id and gi.invitee_id=auth.uid() and gi.status='pending'));
drop policy if exists group_rooms_delete on group_rooms; create policy group_rooms_delete on group_rooms for delete to authenticated using(creator_id=auth.uid());
drop policy if exists group_members_read on group_members; create policy group_members_read on group_members for select to authenticated using(public.is_group_member(group_id));
drop policy if exists group_messages_read on group_messages; create policy group_messages_read on group_messages for select to authenticated using(public.is_group_member(group_id));
drop policy if exists group_messages_send on group_messages; create policy group_messages_send on group_messages for insert to authenticated with check(sender_id=auth.uid() and public.is_group_member(group_id));
drop policy if exists group_invites_read on group_invites; create policy group_invites_read on group_invites for select to authenticated using(inviter_id=auth.uid() or invitee_id=auth.uid() or public.is_group_member(group_id));
drop policy if exists group_polls_read on group_polls; create policy group_polls_read on group_polls for select to authenticated using(public.is_group_member(group_id));
drop policy if exists group_polls_insert on group_polls; create policy group_polls_insert on group_polls for insert to authenticated with check(creator_id=auth.uid() and public.is_group_member(group_id));
drop policy if exists group_poll_votes_read on group_poll_votes; create policy group_poll_votes_read on group_poll_votes for select to authenticated using(exists(select 1 from group_polls p where p.id=poll_id and public.is_group_member(p.group_id)));
drop policy if exists group_poll_votes_self on group_poll_votes; create policy group_poll_votes_self on group_poll_votes for all to authenticated using(user_id=auth.uid() and exists(select 1 from group_polls p where p.id=poll_id and public.is_group_member(p.group_id))) with check(user_id=auth.uid() and exists(select 1 from group_polls p where p.id=poll_id and public.is_group_member(p.group_id)));
drop policy if exists group_poll_events_read on group_poll_events; create policy group_poll_events_read on group_poll_events for select to authenticated using(exists(select 1 from group_polls p where p.id=poll_id and public.is_group_member(p.group_id)));
drop policy if exists messages_insert on messages; create policy messages_insert on messages for insert to authenticated with check(sender_id=auth.uid() and not public.is_pair_blocked(sender_id,receiver_id));

-- Explicit Data API privileges are needed in addition to RLS policies.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.friend_requests to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert, update, delete on public.messages to authenticated;
grant select, update on public.messages to service_role;
grant select, insert, update, delete on public.push_devices to authenticated;
grant select, delete on public.push_devices to service_role;
grant select, update on public.profiles to service_role;
grant select on public.user_blocks to service_role;
revoke insert, update, delete on public.vibe_requests from authenticated;
grant select on public.vibe_requests to authenticated;
grant select, insert, update, delete on public.vibe_matches to authenticated;
grant select on public.voice_calls to authenticated;
grant update(status,updated_at,ended_at) on public.voice_calls to authenticated;
grant select, insert, delete on public.voice_call_signals to authenticated;
grant usage, select on sequence public.voice_call_signals_id_seq to authenticated;
grant execute on function public.create_voice_call(uuid,text) to authenticated;
grant execute on function public.end_voice_call(uuid,text) to authenticated;
grant select, insert, update, delete on public.game_sessions to authenticated;
grant select, insert, update, delete on public.game_participants to authenticated;
grant execute on function public.leave_game_room(uuid) to authenticated;
grant execute on function public.close_left_game_room(uuid) to authenticated;
grant execute on function public.ludo_join_room(uuid) to authenticated;
grant execute on function public.ludo_invite_player(uuid,uuid) to authenticated;
grant execute on function public.ludo_game_action(uuid,text,integer,text) to authenticated;
grant execute on function public.ludo_rematch(uuid) to authenticated;
grant select, insert, update, delete on public.game_events to authenticated;
grant select, insert, update, delete on public.chat_preferences to authenticated;
grant select, insert, update, delete on public.message_reactions to authenticated;
grant select, insert, update, delete on public.pinned_messages to authenticated;
grant select, insert, update, delete on public.user_blocks to authenticated;
grant select on public.user_reports to authenticated;
grant insert on public.user_reports to authenticated;
grant select, insert, update, delete on public.shared_items to authenticated;
revoke update on public.shared_items from authenticated;
grant update(done) on public.shared_items to authenticated;
grant select, insert, update, delete on public.shared_votes to authenticated;
grant select on public.shared_item_events to authenticated;
grant select, insert on public.pair_journal_entries to authenticated;
grant select, delete on public.group_rooms to authenticated;
grant select on public.group_members to authenticated;
grant select, insert on public.group_messages to authenticated;
grant select on public.group_invites to authenticated;
grant select, insert on public.group_polls to authenticated;
grant select, insert, update on public.group_poll_votes to authenticated;
grant select on public.group_poll_events to authenticated;
grant execute on function public.create_group_room(text,uuid[]) to authenticated;
grant execute on function public.manage_group_member(uuid,uuid,text) to authenticated;
grant execute on function public.update_group_name(uuid,text) to authenticated;
grant execute on function public.delete_group_room(uuid) to authenticated;
grant execute on function public.send_group_invite(uuid,uuid) to authenticated;
grant execute on function public.respond_group_invite(uuid,boolean) to authenticated;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_pair_blocked(uuid,uuid) to authenticated;
grant usage, select on sequence public.game_events_id_seq to authenticated;
grant execute on function public.create_friend_request(uuid) to authenticated;
grant execute on function public.cancel_friend_request(uuid) to authenticated;
grant execute on function public.respond_friend_request(uuid,boolean) to authenticated;
grant execute on function public.create_vibe_request(uuid) to authenticated;
grant execute on function public.respond_vibe_request(uuid,boolean) to authenticated;

-- Enable live one-to-one chat events. The fallback client poll still works if
-- Realtime is temporarily unavailable.
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.message_reactions;
exception when duplicate_object then null;
end $$;

-- Keep the app's social, group, profile and game screens live. This is safe to
-- rerun on an existing project and skips tables already in the publication.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'profiles','friend_requests','friendships','vibe_requests','vibe_matches','voice_calls','voice_call_signals',
    'group_rooms','group_members','group_invites','group_messages','group_polls',
    'group_poll_votes','group_poll_events','game_sessions','game_participants','game_events',
    'shared_items','shared_votes','shared_item_events','pair_journal_entries',
    'chat_preferences','pinned_messages','user_blocks'
  ] loop
    if to_regclass(format('public.%I', table_name)) is not null
      and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=table_name) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end $$;

-- Optional live updates for other features:
-- Those tables are included in the publication block above.

-- Expiring chat uploads: deploy the cleanup Edge Function, enable pg_cron and
-- pg_net, then add these two secrets in Vault (run once, replace placeholders):
-- select vault.create_secret('https://YOUR_PROJECT_REF.supabase.co','vibesync_project_url');
-- select vault.create_secret('YOUR_RANDOM_CLEANUP_SECRET','vibesync_cleanup_secret');
-- Set the same random secret in Edge Function secret ATTACHMENT_CLEANUP_SECRET.
-- Schedule the Storage API cleanup every five minutes (run once):
-- select cron.schedule('vibesync-expire-chat-attachments','*/5 * * * *',$job$
--  select net.http_post(
--   url:=(select decrypted_secret from vault.decrypted_secrets where name='vibesync_project_url')||'/functions/v1/expire-chat-attachments',
--   headers:=jsonb_build_object('Content-Type','application/json','x-cleanup-secret',(select decrypted_secret from vault.decrypted_secrets where name='vibesync_cleanup_secret')),
--   body:='{}'::jsonb
--  );
-- $job$);
