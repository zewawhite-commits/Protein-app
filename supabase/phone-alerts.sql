-- Phone alerts when the app is closed (messages, comments, likes, follows). Safe to run more than once. Adds only; deletes nothing.
-- One row per phone or browser that switched alerts on. Only the server (service key) reads or writes it.
create table if not exists public.push_subscriptions (
  endpoint   text primary key check (char_length(endpoint) <= 1000),
  user_id    uuid not null references auth.users on delete cascade,
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- When a notice was sent to the person's phones, so it's never sent twice.
alter table public.notifications add column if not exists pushed_at timestamptz;
create index if not exists notifications_to_push on public.notifications (actor, created_at) where pushed_at is null;
