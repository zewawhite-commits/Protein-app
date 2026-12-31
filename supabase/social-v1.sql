-- Nutivili social V1: post types and media, profiles, finding people, follow requests, who sees what, and private messages.
-- Run AFTER social.sql, follows.sql, privacy-messaging.sql, comment-replies.sql and phone-alerts.sql.
-- Only adds to what is there: no post, message, profile or follow is removed. Safe to run again.
-- The app works without it (photo posts, exact @username search), and switches the rest on by itself once this has run.

-- ───────────────────────── Who sees what ─────────────────────────
-- Each choice is 'everyone', 'followers' or 'nobody' (only me). A private profile is never wider than 'followers'.
alter table public.privacy_settings add column if not exists posts_to text not null default 'everyone' check (posts_to in ('everyone', 'followers', 'nobody'));
alter table public.privacy_settings add column if not exists progress_to text not null default 'everyone' check (progress_to in ('everyone', 'followers', 'nobody'));
alter table public.privacy_settings add column if not exists activity_to text not null default 'everyone' check (activity_to in ('everyone', 'followers', 'nobody'));
-- Followers' messages go straight to Chats. Empty = yes for a private profile (its followers were approved), no for a public one.
alter table public.privacy_settings add column if not exists trust_followers boolean;
alter table public.privacy_settings add column if not exists show_online boolean not null default false;
update public.privacy_settings set activity_to = 'nobody' where not show_activity and activity_to <> 'nobody';

create or replace function public.setting_of(u uuid) returns public.privacy_settings
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p from privacy_settings p where p.user_id = u),
    jsonb_populate_record(null::privacy_settings, jsonb_build_object('user_id', u, 'dm_from', 'everyone', 'private_profile', false, 'show_follows', true,
      'read_receipts', true, 'show_activity', true, 'notify', '{}'::jsonb, 'updated_at', now(), 'posts_to', 'everyone', 'progress_to', 'everyone', 'activity_to', 'everyone', 'show_online', false)));
$$;
revoke all on function public.setting_of(uuid) from public, anon, authenticated;

-- An app that hasn't updated yet only knows the old on/off switch: keep the two in step.
create or replace function public.privacy_in_step() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.show_activity is distinct from old.show_activity and new.activity_to = old.activity_to then
    new.activity_to := case when new.show_activity then 'everyone' else 'nobody' end;
  elsif tg_op = 'INSERT' and not new.show_activity then new.activity_to := 'nobody'; end if;
  new.show_activity := new.activity_to <> 'nobody';
  return new;
end $$;
drop trigger if exists privacy_in_step on public.privacy_settings;
create trigger privacy_in_step before insert or update on public.privacy_settings for each row execute function public.privacy_in_step();

create or replace function public.may_see(viewer uuid, owner uuid, audience text) returns boolean
language sql stable security definer set search_path = public as $$
  select viewer is not null and (viewer = owner or (not public.is_blocked(viewer, owner) and case
    when audience = 'nobody' then false
    when audience = 'followers' or (public.setting_of(owner)).private_profile then public.follows_user(viewer, owner)
    else true end));
$$;
revoke all on function public.may_see(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.can_see_posts_of(u uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.may_see(auth.uid(), u, (public.setting_of(u)).posts_to); $$;
-- Shared meals and progress can be kept closer than other posts.
create or replace function public.can_see_post(u uuid, progress boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_see_posts_of(u) and (not progress or public.may_see(auth.uid(), u, (public.setting_of(u)).progress_to));
$$;
create or replace function public.can_see_activity(u uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.may_see(auth.uid(), u, (public.setting_of(u)).activity_to); $$;
revoke all on function public.can_see_posts_of(uuid), public.can_see_post(uuid, boolean), public.can_see_activity(uuid) from public, anon;
grant execute on function public.can_see_posts_of(uuid), public.can_see_post(uuid, boolean), public.can_see_activity(uuid) to authenticated;

-- ───────────────────────── Posts ─────────────────────────
alter table public.posts add column if not exists kind text check (kind in ('journey', 'meal', 'workout', 'tip', 'question', 'general'));
-- [{ "path": "...", "type": "image" | "video" | "audio", "thumb": "...", "seconds": 28, "label": "Week 1" }]
alter table public.posts add column if not exists media jsonb check (media is null or (jsonb_typeof(media) = 'array' and jsonb_array_length(media) between 1 and 10 and pg_column_size(media) < 8000));
alter table public.posts add column if not exists tags text[] check (tags is null or (cardinality(tags) <= 5 and char_length(array_to_string(tags, ',')) <= 150));
alter table public.posts add column if not exists edited_at timestamptz;
-- Longer stories: the text of a post can be up to 2,000 characters (was 500).
alter table public.posts drop constraint if exists posts_caption_check;
alter table public.posts add constraint posts_caption_check check (char_length(caption) <= 2000);
create index if not exists posts_user_time on public.posts (user_id, created_at desc);
create index if not exists posts_kind_time on public.posts (group_id, kind, created_at desc);

-- People can edit their own posts. What can't be changed: who wrote it, where, and when.
drop policy if exists "posts: edit own" on public.posts;
create policy "posts: edit own" on public.posts for update using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(group_id));

create or replace function public.post_rules() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.id := old.id; new.user_id := old.user_id; new.group_id := old.group_id; new.created_at := old.created_at;
    new.edited_at := now();
  end if;
  -- Files must be the author's own uploads for this post's group.
  if new.media is not null and exists (
    select 1 from jsonb_array_elements(new.media) m
    where coalesce(m ->> 'type', '') not in ('image', 'video', 'audio')
       or coalesce(m ->> 'path', '') not like new.group_id::text || '/' || new.user_id::text || '/%'
       or (m ? 'thumb' and coalesce(m ->> 'thumb', '') not like new.group_id::text || '/' || new.user_id::text || '/%')
  ) then raise exception 'That file can’t be attached.'; end if;
  return new;
end $$;
drop trigger if exists post_rules on public.posts;
create trigger post_rules before insert or update on public.posts for each row execute function public.post_rules();

-- Photos, short videos and voice notes, up to 50 MB each.
update storage.buckets set file_size_limit = 52428800, allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac', 'audio/x-m4a']
where id = 'post-photos';
-- A private person's files open only for the people who may see their posts.
drop policy if exists "post photos: members read" on storage.objects;
create policy "post photos: members read" on storage.objects for select using (
  bucket_id = 'post-photos' and public.is_member(((storage.foldername(name))[1])::uuid)
  -- The file opens when its post does ("exists (… posts …)" goes through the rules on posts), or for its owner.
  and ((storage.foldername(name))[2] = auth.uid()::text or exists (
    select 1 from public.posts p where p.user_id = ((storage.foldername(objects.name))[2])::uuid
      and (p.photo_path = objects.name or p.media @> jsonb_build_array(jsonb_build_object('path', objects.name)) or p.media @> jsonb_build_array(jsonb_build_object('thumb', objects.name))))));

drop policy if exists "posts: members read" on public.posts;
create policy "posts: members read" on public.posts for select using (
  public.is_member(group_id) and public.can_see_post(user_id, coalesce(kind in ('journey', 'meal'), false) or meal is not null or kcal is not null));

-- ───────────────────────── Profiles ─────────────────────────
alter table public.profiles_public add column if not exists bio text check (char_length(bio) <= 160);
alter table public.profiles_public add column if not exists interests text[] check (interests is null or (cardinality(interests) <= 6 and char_length(array_to_string(interests, ',')) <= 200));

-- Streak and active days have their own table, so "who can see my activity" is a rule and not just a hidden box.
create table if not exists public.profile_activity (
  user_id        uuid primary key default auth.uid() references auth.users on delete cascade,
  streak         integer not null default 0 check (streak between 0 and 20000),
  longest_streak integer not null default 0 check (longest_streak between 0 and 20000),
  active_days    integer not null default 0 check (active_days between 0 and 40000),
  -- The last day anything was logged, so a streak that has ended isn't shown as still running.
  last_active    date,
  updated_at     timestamptz not null default now()
);
alter table public.profile_activity enable row level security;
revoke all on public.profile_activity from anon;
drop policy if exists "activity: read" on public.profile_activity;
create policy "activity: read" on public.profile_activity for select to authenticated using (user_id = auth.uid() or public.can_see_activity(user_id));
drop policy if exists "activity: add own" on public.profile_activity;
create policy "activity: add own" on public.profile_activity for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "activity: change own" on public.profile_activity;
create policy "activity: change own" on public.profile_activity for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The old streak on the profile row is readable by everyone, so it stays empty from now on (the app fills the table above).
create or replace function public.hide_streak() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.streak := 0;
  if public.has_banned(coalesce(new.display_name, '') || ' ' || coalesce(new.bio, '')) then
    raise exception 'This breaks our community rules (no harassment or abuse). Please rephrase.';
  end if;
  return new;
end $$;
update public.profiles_public set streak = 0 where streak <> 0;

-- Someone who blocked you can't be looked up, on any screen or directly.
create or replace function public.blocked_me(u uuid) returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from blocks where blocker = u and blocked = auth.uid()); $$;
revoke all on function public.blocked_me(uuid) from public, anon;
grant execute on function public.blocked_me(uuid) to authenticated;
drop policy if exists "profiles: read group mates" on public.profiles_public;
create policy "profiles: read group mates" on public.profiles_public for select to authenticated using (user_id = auth.uid() or (public.shares_group(user_id) and not public.blocked_me(user_id)));
drop policy if exists "profiles: read chat partners" on public.profiles_public;
create policy "profiles: read chat partners" on public.profiles_public for select to authenticated using (
  not public.blocked_me(user_id) and exists (select 1 from direct_messages m where (m.sender = auth.uid() and m.recipient = profiles_public.user_id) or (m.recipient = auth.uid() and m.sender = profiles_public.user_id)));

-- Usernames: one change every 14 days, and a name someone just gave up can't be taken by anyone else for 30 days.
create table if not exists public.username_history (
  username text primary key,
  user_id  uuid not null references auth.users on delete cascade,
  freed_at timestamptz not null default now()
);
alter table public.username_history enable row level security;
revoke all on public.username_history from anon, authenticated;
create or replace function public.username_free(p_username text, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select lower(trim(p_username)) !~ '^(admin|administrator|support|help|official|moderator|mod|staff|team|security|nutivili.*|coach)$'
    and not exists (select 1 from profiles_public where username = lower(trim(p_username)) and user_id is distinct from p_user)
    and not exists (select 1 from username_history where username = lower(trim(p_username)) and user_id is distinct from p_user and freed_at > now() - interval '30 days');
$$;
revoke all on function public.username_free(text, uuid) from public, anon, authenticated;
create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$ select public.username_free(p_username, auth.uid()); $$;
create or replace function public.username_rules() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.username is null then new.username := old.username; end if;
    if new.username is not distinct from old.username then return new; end if;
  end if;
  if new.username is null then return new; end if;
  if not public.username_free(new.username, new.user_id) then raise exception 'That username is taken.'; end if;
  if tg_op = 'UPDATE' and old.username is not null then
    if exists (select 1 from username_history where user_id = new.user_id and freed_at > now() - interval '14 days') then
      raise exception 'You can change your username once every 14 days.';
    end if;
    insert into username_history (username, user_id) values (old.username, new.user_id)
      on conflict (username) do update set user_id = excluded.user_id, freed_at = now();
  end if;
  return new;
end $$;
drop trigger if exists username_rules on public.profiles_public;
create trigger username_rules before insert or update of username on public.profiles_public for each row execute function public.username_rules();

-- ───────────────────────── Follow requests (private profiles) ─────────────────────────
create table if not exists public.follow_requests (
  requester  uuid not null default auth.uid() references auth.users on delete cascade,
  target     uuid not null references auth.users on delete cascade,
  approved   boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (requester, target),
  check (requester <> target)
);
create index if not exists follow_requests_target on public.follow_requests (target, created_at desc);
alter table public.follow_requests enable row level security;
-- The two people involved can see a request; either can remove it (cancel or decline). Only the functions below create or approve one.
drop policy if exists "follow requests: see mine" on public.follow_requests;
create policy "follow requests: see mine" on public.follow_requests for select using (auth.uid() in (requester, target) and not public.is_blocked(requester, target));
drop policy if exists "follow requests: remove" on public.follow_requests;
create policy "follow requests: remove" on public.follow_requests for delete using (auth.uid() in (requester, target));

-- One way in: following a private person becomes a request; following anyone else is immediate.
create or replace function public.gate_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_blocked(new.follower, new.followee) then raise exception 'You can’t follow this person.'; end if;
  if (public.setting_of(new.followee)).private_profile
     and not exists (select 1 from follow_requests r where r.requester = new.follower and r.target = new.followee and r.approved) then
    if not exists (select 1 from follows f where f.follower = new.follower and f.followee = new.followee) then
      insert into follow_requests (requester, target) values (new.follower, new.followee) on conflict do nothing;
      if found then perform public.notify(new.followee, 'follow_request', new.follower, null, 'asked to follow you'); end if;
    end if;
    return null;
  end if;
  return new;
end $$;
drop trigger if exists gate_follow on public.follows;
create trigger gate_follow before insert on public.follows for each row execute function public.gate_follow();

create or replace function public.accept_follow(p_requester uuid) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update follow_requests set approved = true where requester = p_requester and target = auth.uid();
  if not found then return false; end if;
  insert into follows (follower, followee) values (p_requester, auth.uid()) on conflict do nothing;
  return true;
end $$;
revoke all on function public.accept_follow(uuid) from public, anon;
grant execute on function public.accept_follow(uuid) to authenticated;

-- Going public lets the people who were waiting in.
create or replace function public.open_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.private_profile and not new.private_profile then
    update follow_requests set approved = true where target = new.user_id;
    insert into follows (follower, followee) select requester, target from follow_requests where target = new.user_id on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists open_profile on public.privacy_settings;
create trigger open_profile after update on public.privacy_settings for each row execute function public.open_profile();

-- Notifications for requests and acceptances, under the same "New followers" switch.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('message', 'request', 'request_accepted', 'follow', 'follow_request', 'follow_accepted', 'like', 'comment', 'reply', 'mention', 'security'));

create or replace function public.notify(p_user uuid, p_kind text, p_actor uuid, p_ref text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare prefs jsonb; k text;
begin
  if p_user is null or p_user = p_actor then return; end if;
  if p_actor is not null and public.is_blocked(p_user, p_actor) then return; end if;
  prefs := (public.setting_of(p_user)).notify;
  k := case when p_kind in ('follow_request', 'follow_accepted') then 'follow' when p_kind in ('reply', 'mention') then 'comment' else p_kind end;
  if coalesce((prefs ->> p_kind)::boolean, (prefs ->> k)::boolean, true) = false then return; end if;
  insert into notifications (user_id, kind, actor, ref, body) values (p_user, p_kind, p_actor, p_ref, left(p_body, 300));
end $$;
revoke all on function public.notify(uuid, text, uuid, text, text) from public, anon, authenticated;

-- An accepted request tells the person who asked; an ordinary follow tells the person followed (once a day at most, so
-- following and unfollowing over and over can't be used to pester someone).
create or replace function public.notify_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from follow_requests where requester = new.follower and target = new.followee and approved;
  if found then
    perform public.notify(new.follower, 'follow_accepted', new.followee, null, 'accepted your follow request');
  else
    delete from follow_requests where requester = new.follower and target = new.followee;
    if not exists (select 1 from notifications where user_id = new.followee and actor = new.follower and kind = 'follow' and created_at > now() - interval '1 day') then
      perform public.notify(new.followee, 'follow', new.follower, null, 'started following you');
    end if;
  end if;
  return new;
end $$;

create or replace function public.on_block() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from follows where (follower = new.blocker and followee = new.blocked) or (follower = new.blocked and followee = new.blocker);
  delete from follow_requests where (requester = new.blocker and target = new.blocked) or (requester = new.blocked and target = new.blocker);
  delete from dm_accepts where (owner = new.blocker and other = new.blocked) or (owner = new.blocked and other = new.blocker);
  return new;
end $$;

-- A person can remove a follower (the other person isn't told).
drop policy if exists "remove a follower" on public.follows;
create policy "remove a follower" on public.follows for delete using (auth.uid() = followee);

-- ───────────────────────── Finding people ─────────────────────────
-- With words: matches on username or name. Without: people to discover (shared interests, then who posted lately).
-- Never returns the person asking, anyone blocked either way, or any count of followers.
create or replace function public.find_people(q text default '', lim integer default 30)
returns table (user_id uuid, display_name text, username text, avatar text, photo_path text, bio text, interests text[], is_private boolean)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id, lower(regexp_replace(trim(coalesce(q, '')), '^@', '')) as term,
                     coalesce((select p.interests from profiles_public p where p.user_id = auth.uid()), '{}') as likes)
  select p.user_id, p.display_name, p.username, p.avatar, p.photo_path, p.bio, p.interests,
         coalesce((select s.private_profile from privacy_settings s where s.user_id = p.user_id), false)
  from profiles_public p, me
  where me.id is not null and p.user_id <> me.id and p.username is not null and not public.is_blocked(me.id, p.user_id)
    and case when me.term = '' then not exists (select 1 from follows f where f.follower = me.id and f.followee = p.user_id)
             else char_length(me.term) >= 2 and (position(me.term in p.username) > 0 or position(me.term in lower(p.display_name)) > 0) end
  order by
    case when me.term = '' then 0 when p.username = me.term then 0 when lower(p.display_name) = me.term then 1
         when left(p.username, char_length(me.term)) = me.term then 2 when left(lower(p.display_name), char_length(me.term)) = me.term then 3 else 4 end,
    (select count(*) from unnest(coalesce(p.interests, '{}')) i where i = any (me.likes)) desc,
    (select max(x.created_at) from posts x where x.user_id = p.user_id) desc nulls last, p.username
  limit least(greatest(coalesce(lim, 30), 1), 50);
$$;
revoke all on function public.find_people(text, integer) from public, anon;
grant execute on function public.find_people(text, integer) to authenticated;

-- So a profile can say "This profile is private" instead of looking empty.
create or replace function public.is_private_profile(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and not public.is_blocked(auth.uid(), u) and coalesce((select private_profile from privacy_settings where user_id = u), false);
$$;
revoke all on function public.is_private_profile(uuid) from public, anon;
grant execute on function public.is_private_profile(uuid) to authenticated;

-- ───────────────────────── Private messages ─────────────────────────
-- Whose messages land in my Chats: people I follow, people I accepted or wrote to myself, and approved followers.
-- Everyone else waits in Requests. A restricted person always waits.
create or replace function public.dm_trusted(owner uuid, other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from restricts r where r.owner = dm_trusted.owner and r.restricted = dm_trusted.other)
     and (public.follows_user(dm_trusted.owner, dm_trusted.other)
       or exists (select 1 from dm_accepts a where a.owner = dm_trusted.owner and a.other = dm_trusted.other)
       or exists (select 1 from direct_messages m where m.sender = dm_trusted.owner and m.recipient = dm_trusted.other)
       or (public.follows_user(dm_trusted.other, dm_trusted.owner)
           and coalesce((public.setting_of(dm_trusted.owner)).trust_followers, (public.setting_of(dm_trusted.owner)).private_profile)));
$$;
revoke all on function public.dm_trusted(uuid, uuid) from public, anon, authenticated;
create index if not exists dm_sender_time on public.direct_messages (sender, recipient, created_at desc);
create index if not exists dm_recipient_time on public.direct_messages (recipient, created_at desc);
create index if not exists dm_file on public.direct_messages ((attachment ->> 'path')) where attachment is not null;

-- Before someone accepts: words only, three messages at most, and 20 new people a day. Counted here, so deleting a message doesn't reset it.
create table if not exists public.dm_requests (
  sender    uuid not null references auth.users on delete cascade,
  recipient uuid not null references auth.users on delete cascade,
  sent      integer not null default 0,
  first_at  timestamptz not null default now(),
  last_at   timestamptz not null default now(),
  primary key (sender, recipient)
);
alter table public.dm_requests enable row level security;
revoke all on public.dm_requests from anon, authenticated;
create or replace function public.dm_limits() returns trigger language plpgsql security definer set search_path = public as $$
declare r dm_requests;
begin
  if (select count(*) from direct_messages where sender = new.sender and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'You’re sending messages too quickly. Wait a minute.';
  end if;
  if public.dm_trusted(new.recipient, new.sender) or not public.can_message(new.sender, new.recipient) then return new; end if;
  if new.attachment is not null then raise exception 'You can send files once they accept your message.'; end if;
  select * into r from dm_requests where sender = new.sender and recipient = new.recipient for update;
  if found and r.last_at > now() - interval '30 days' then
    if r.sent >= 3 then raise exception 'Wait for them to accept before sending more.'; end if;
    update dm_requests set sent = sent + 1, last_at = now() where sender = new.sender and recipient = new.recipient;
  else
    if (select count(*) from dm_requests where sender = new.sender and first_at > now() - interval '1 day') >= 20 then
      raise exception 'You’ve messaged a lot of new people today. Try again tomorrow.';
    end if;
    insert into dm_requests (sender, recipient, sent) values (new.sender, new.recipient, 1)
      on conflict (sender, recipient) do update set sent = 1, first_at = now(), last_at = now();
  end if;
  return new;
end $$;
drop trigger if exists dm_limits on public.direct_messages;
create trigger dm_limits before insert on public.direct_messages for each row execute function public.dm_limits();

-- Delete one message for me only.
create table if not exists public.dm_hidden (
  owner      uuid not null default auth.uid() references auth.users on delete cascade,
  message_id uuid not null references public.direct_messages (id) on delete cascade,
  primary key (owner, message_id)
);
alter table public.dm_hidden enable row level security;
revoke all on public.dm_hidden from anon;
drop policy if exists "hidden: own" on public.dm_hidden;
create policy "hidden: own" on public.dm_hidden for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "dm: read own" on public.direct_messages;
create policy "dm: read own" on public.direct_messages for select using (
  auth.uid() in (sender, recipient)
  and not public.is_blocked(sender, recipient)
  and not exists (select 1 from dm_hidden h where h.owner = auth.uid() and h.message_id = direct_messages.id)
  and not exists (
    select 1 from dm_cleared c
    where c.owner = auth.uid() and c.other = case when sender = auth.uid() then recipient else sender end
      and direct_messages.created_at <= c.cleared_before
  )
);

-- How far I've read, for my own unread count. The other person never sees this (read receipts are separate and can be off).
create table if not exists public.dm_seen (
  owner   uuid not null default auth.uid() references auth.users on delete cascade,
  other   uuid not null references auth.users on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (owner, other)
);
alter table public.dm_seen enable row level security;
revoke all on public.dm_seen from anon;
drop policy if exists "seen: own" on public.dm_seen;
create policy "seen: own" on public.dm_seen for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

create or replace function public.in_my_chats(other uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.dm_trusted(auth.uid(), other); $$;
revoke all on function public.in_my_chats(uuid) from public, anon;
grant execute on function public.in_my_chats(uuid) to authenticated;

-- Every conversation with its last message. Runs with the reader's own rights, so blocks and deletions apply.
create or replace function public.my_chats() returns table (other uuid, last jsonb, unread bigint, request boolean, archived boolean, muted boolean)
language sql stable security invoker set search_path = public as $$
  with mine as (
    select m.*, case when m.sender = (select auth.uid()) then m.recipient else m.sender end as peer
    from direct_messages m where m.sender = (select auth.uid()) or m.recipient = (select auth.uid())
  ), latest as (select distinct on (peer) peer, to_jsonb(mine) - 'peer' - 'recipe' || jsonb_build_object('recipe', case when recipe is null then null else jsonb_build_object('name', recipe -> 'name') end) as msg, created_at
    from mine order by peer, created_at desc)
  select l.peer, l.msg,
    (select count(*) from mine where mine.peer = l.peer and mine.sender = l.peer and mine.read_at is null
       and mine.created_at > coalesce((select s.seen_at from dm_seen s where s.owner = (select auth.uid()) and s.other = l.peer), '-infinity')),
    not public.in_my_chats(l.peer),
    exists (select 1 from dm_archived a where a.owner = (select auth.uid()) and a.other = l.peer),
    exists (select 1 from dm_muted u where u.owner = (select auth.uid()) and u.other = l.peer)
  from latest l order by l.created_at desc limit 300;
$$;
revoke all on function public.my_chats() from public, anon;
grant execute on function public.my_chats() to authenticated;

-- "Online" and "last active": only between two people who both switched it on and both have each other in Chats.
create table if not exists public.presence (user_id uuid primary key references auth.users on delete cascade, seen_at timestamptz not null default now());
alter table public.presence enable row level security;
revoke all on public.presence from anon, authenticated;
create or replace function public.touch_seen() returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if (public.setting_of(auth.uid())).show_online then
    insert into presence (user_id) values (auth.uid()) on conflict (user_id) do update set seen_at = now();
  else delete from presence where user_id = auth.uid(); end if;
end $$;
-- What the chat screen needs to know about the other person.
create or replace function public.chat_state(other uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'can', public.can_message(auth.uid(), other),
    'trusted', public.dm_trusted(other, auth.uid()),
    'left', greatest(0, 3 - coalesce((select sent from dm_requests r where r.sender = auth.uid() and r.recipient = other and r.last_at > now() - interval '30 days'), 0)),
    'seen', case when (public.setting_of(auth.uid())).show_online and (public.setting_of(other)).show_online and not public.is_blocked(auth.uid(), other)
      and public.dm_trusted(other, auth.uid()) and public.dm_trusted(auth.uid(), other) then (select seen_at from presence p where p.user_id = other) end) end;
$$;
revoke all on function public.touch_seen(), public.chat_state(uuid) from public, anon;
grant execute on function public.touch_seen(), public.chat_state(uuid) to authenticated;

-- Photos, videos, voice notes and documents in chats, up to 50 MB each, never public.
update storage.buckets set public = false, file_size_limit = 52428800, allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm',
  'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac', 'audio/x-m4a',
  'application/pdf', 'text/plain', 'text/csv', 'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']
where id = 'dm-files';
-- A file opens for its sender, and for the other person while they can still see its message.
drop policy if exists "dm files: participants read" on storage.objects;
create policy "dm files: participants read" on storage.objects for select using (
  bucket_id = 'dm-files' and auth.uid() is not null
  and auth.uid()::text in ((storage.foldername(name))[1], (storage.foldername(name))[2])
  and not public.is_blocked(((storage.foldername(name))[1])::uuid, ((storage.foldername(name))[2])::uuid)
  and ((storage.foldername(name))[1] = auth.uid()::text or exists (select 1 from public.direct_messages m where m.attachment ->> 'path' = objects.name)));
drop policy if exists "dm files: sender uploads" on storage.objects;
create policy "dm files: sender uploads" on storage.objects for insert with check (
  bucket_id = 'dm-files' and (storage.foldername(name))[1] = auth.uid()::text
  and coalesce((public.chat_state(((storage.foldername(name))[2])::uuid) ->> 'can')::boolean, false)
  and coalesce((public.chat_state(((storage.foldername(name))[2])::uuid) ->> 'trusted')::boolean, false));

revoke all on function public.privacy_in_step(), public.username_rules(), public.dm_limits(), public.gate_follow(), public.post_rules(), public.open_profile(), public.notify_follow(), public.on_block(), public.hide_streak() from public, anon, authenticated;

notify pgrst, 'reload schema';
