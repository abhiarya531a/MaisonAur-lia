-- One-time setup for browser push notification subscriptions.
create table if not exists public.push_devices (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_devices_user_id on public.push_devices(user_id);
alter table public.push_devices enable row level security;

drop policy if exists push_devices_own on public.push_devices;
create policy push_devices_own on public.push_devices for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_devices to authenticated;
grant select, delete on public.push_devices to service_role;
