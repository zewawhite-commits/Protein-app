-- What went wrong (AI requests and app crashes), for the owner's page. No personal data. Already in the live database;
-- kept here so a new one can be built from these files. Safe to run more than once.
create table if not exists public.ai_errors (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  feature text not null,
  status  integer,
  message text
);
alter table public.ai_errors enable row level security;
revoke all on public.ai_errors from anon, authenticated;
