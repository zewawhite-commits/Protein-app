-- Nutivili AI — replies under a comment, and likes on comments.
-- Run after social.sql and privacy-messaging.sql (again if privacy-messaging.sql is re-run: both define
-- notify_comment). Only adds things; safe to run more than once. Until it's run the app still works:
-- a reply is an ordinary comment that starts with @name, and the like button is hidden.

-- ───────────────────────── Replies ─────────────────────────
alter table public.comments add column if not exists parent_id uuid;
-- A reply always belongs to the same post as the comment it answers, and goes when that comment is deleted.
create unique index if not exists comments_id_post on public.comments (id, post_id);
do $$ begin
  alter table public.comments add constraint comments_parent_same_post
    foreign key (parent_id, post_id) references public.comments (id, post_id) on delete cascade;
exception when duplicate_object then null; end $$;
create index if not exists comments_parent on public.comments (parent_id) where parent_id is not null;

-- ───────────────────────── Likes ─────────────────────────
create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_likes_user on public.comment_likes (user_id);
alter table public.comment_likes enable row level security;
revoke all on public.comment_likes from anon;
grant select, insert, delete on public.comment_likes to authenticated;
-- "exists (… comments …)" goes through the rules on comments: same group, nobody blocked.
drop policy if exists "comment likes: read" on public.comment_likes;
create policy "comment likes: read" on public.comment_likes for select to authenticated using (
  not public.is_blocked((select auth.uid()), user_id) and exists (select 1 from public.comments c where c.id = comment_id));
drop policy if exists "comment likes: add own" on public.comment_likes;
create policy "comment likes: add own" on public.comment_likes for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.comments c where c.id = comment_id));
drop policy if exists "comment likes: remove own" on public.comment_likes;
create policy "comment likes: remove own" on public.comment_likes for delete to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────── Notifications ─────────────────────────
-- The person replied to hears about the reply; the post's owner hears about the comment (once, if that's the same person).
create or replace function public.notify_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid; answered uuid;
begin
  select user_id into owner from posts where id = new.post_id;
  if new.parent_id is not null then
    select user_id into answered from comments where id = new.parent_id;
    perform public.notify(answered, 'reply', new.user_id, new.post_id::text, left(new.body, 120));
  end if;
  if owner is distinct from answered then
    perform public.notify(owner, 'comment', new.user_id, new.post_id::text, left(new.body, 120));
  end if;
  return new;
end $$;

-- ref is "<post>#<comment>", so liking a comment and reacting to the post are told apart.
create or replace function public.notify_comment_like() returns trigger language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select user_id, post_id into c from comments where id = new.comment_id;
  if not exists (select 1 from notifications where user_id = c.user_id and actor = new.user_id and kind = 'like' and ref = c.post_id || '#' || new.comment_id) then
    perform public.notify(c.user_id, 'like', new.user_id, c.post_id || '#' || new.comment_id, 'liked your comment');
  end if;
  return new;
end $$;
revoke all on function public.notify_comment_like() from public, anon, authenticated;
drop trigger if exists notify_comment_like on public.comment_likes;
create trigger notify_comment_like after insert on public.comment_likes for each row execute function public.notify_comment_like();

notify pgrst, 'reload schema';
