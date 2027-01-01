-- Wellness Library: articles the owner adds or edits in the app. Safe to run more than once. Adds only; deletes nothing.
-- The guides that come with the app aren't in here. A row with the same id replaces one; `hidden` takes it down.
-- Only the server (service key) reads or writes it: drafts can't be reached from anyone's app or by a direct request.
create table if not exists public.wellness_articles (
  id         text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  draft      jsonb check (draft is null or (jsonb_typeof(draft) = 'object' and pg_column_size(draft) <= 100000)),
  live       jsonb check (live is null or (jsonb_typeof(live) = 'object' and pg_column_size(live) <= 100000)),
  hidden     boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users on delete set null
);
alter table public.wellness_articles enable row level security;
revoke all on public.wellness_articles from public, anon, authenticated;
grant select, insert, update, delete on public.wellness_articles to service_role;
