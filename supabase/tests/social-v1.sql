-- Three people on a private copy of the database: post rules, private profiles, follow requests, finding people.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/social-v1.sql   (everything is rolled back)
\set QUIET 1
begin;
\set a '''a1a1a1a1-0000-0000-0000-000000000001'''
\set b '''b1b1b1b1-0000-0000-0000-000000000002'''
\set c '''c1c1c1c1-0000-0000-0000-000000000003'''
\set g '''00000000-0000-0000-0000-00000000c0de'''
create function pg_temp.be(u text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u, true); end $$;
create function pg_temp.ok(what text, yes boolean) returns void language plpgsql as $$ begin if yes is not true then raise exception 'FAIL %', what; end if; raise notice 'PASS %', what; end $$;
-- Runs a statement and says whether it was refused.
create function pg_temp.refused(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;
create function pg_temp.told(u uuid, k text) returns bigint language sql security definer as $$ select count(*) from public.notifications where user_id = u and kind = k $$;
insert into auth.users values (:a,'a@t.invalid'),(:b,'b@t.invalid'),(:c,'c@t.invalid');
insert into group_members (group_id, user_id) values (:g,:a),(:g,:b),(:g,:c);
insert into profiles_public (user_id, display_name, username, interests) values (:a,'Zz Ada Moore','zzada','{Nutrition}'),(:b,'Zz Ben Cole','zzben','{Nutrition,Fitness}'),(:c,'Zz Cy','zzcy','{Yoga}');
set local role authenticated;
-- Posts
select pg_temp.be(:a);
insert into posts (id, group_id, user_id, title, kind, media, tags) values ('d1d1d1d1-0000-0000-0000-000000000001',:g,:a,'Week 8','journey',jsonb_build_array(jsonb_build_object('type','image','path',:g||'/'||:a||'/x.jpg','label','Week 1')),'{Fitness}');
select pg_temp.ok('a post type outside the list is refused', pg_temp.refused($$insert into posts (group_id,user_id,title,kind) values ('00000000-0000-0000-0000-00000000c0de','a1a1a1a1-0000-0000-0000-000000000001','x','race')$$));
select pg_temp.ok('someone else''s file can''t be attached', pg_temp.refused($$insert into posts (group_id,user_id,title,media) values ('00000000-0000-0000-0000-00000000c0de','a1a1a1a1-0000-0000-0000-000000000001','x','[{"type":"image","path":"00000000-0000-0000-0000-00000000c0de/b1b1b1b1-0000-0000-0000-000000000002/x.jpg"}]')$$));
select pg_temp.ok('can''t post as someone else', pg_temp.refused($$insert into posts (group_id,user_id,title) values ('00000000-0000-0000-0000-00000000c0de','b1b1b1b1-0000-0000-0000-000000000002','x')$$));
update posts set title = 'Week 9', created_at = now() - interval '9 years' where id = 'd1d1d1d1-0000-0000-0000-000000000001';
select pg_temp.ok('the author can edit; the date stays', (select title = 'Week 9' and edited_at is not null and created_at > now() - interval '1 day' from posts where id = 'd1d1d1d1-0000-0000-0000-000000000001'));
select pg_temp.ok('abuse is still blocked when editing', pg_temp.refused($$update posts set caption = 'kill yourself' where id = 'd1d1d1d1-0000-0000-0000-000000000001'$$));
select pg_temp.be(:b);
update posts set title = 'hacked' where id = 'd1d1d1d1-0000-0000-0000-000000000001'; delete from posts where id = 'd1d1d1d1-0000-0000-0000-000000000001';
select pg_temp.ok('nobody else can edit or delete it', (select title = 'Week 9' from posts where id = 'd1d1d1d1-0000-0000-0000-000000000001'));
-- Finding people
select pg_temp.ok('found by part of a name', (select count(*) = 1 from find_people('ada mo')));
select pg_temp.ok('found by @username', (select username = 'zzada' from find_people('@ZZADA') limit 1));
select pg_temp.ok('one letter finds nobody', (select count(*) = 0 from find_people('z')));
select pg_temp.ok('% and _ are ordinary letters', (select count(*) = 0 from find_people('%%')));
select pg_temp.ok('you never find yourself', (select count(*) = 0 from find_people('zzben')));
select pg_temp.ok('shared interests come first', (select array_position(array_agg(username), 'zzada') < coalesce(array_position(array_agg(username), 'zzcy'), 99) from find_people('', 50)));
-- Following
insert into follows (followee) values (:a);
select pg_temp.ok('following twice is refused', pg_temp.refused($$insert into follows (followee) values ('a1a1a1a1-0000-0000-0000-000000000001')$$));
select pg_temp.ok('one follow, one notification', (select count(*) = 1 from follows where follower = :b and followee = :a) and pg_temp.told(:a,'follow') = 1);
select pg_temp.ok('people you follow leave the suggestions', not exists (select 1 from find_people('', 50) where username = 'zzada'));
select pg_temp.be(:c);
select pg_temp.ok('others can''t see who follows whom', (select count(*) = 0 from follows));
-- Private profile
select pg_temp.be(:a); insert into privacy_settings (private_profile) values (true);
select pg_temp.be(:b); select pg_temp.ok('a follower still sees a private person''s posts', (select count(*) = 1 from posts where user_id = :a));
select pg_temp.be(:c);
select pg_temp.ok('others don''t', (select count(*) = 0 from posts where user_id = :a));
select pg_temp.ok('and the profile says it is private', is_private_profile(:a));
insert into follows (followee) values (:a);
insert into follows (followee) values (:a);
select pg_temp.ok('following a private person makes one request', (select count(*) = 1 from follow_requests) and (select count(*) = 0 from follows) and pg_temp.told(:a,'follow_request') = 1);
select pg_temp.ok('still no posts while waiting', (select count(*) = 0 from posts where user_id = :a));
update follow_requests set approved = true;
select pg_temp.ok('nobody can approve their own request', pg_temp.refused($$insert into follow_requests (target, approved) values ('b1b1b1b1-0000-0000-0000-000000000002', true)$$) and not accept_follow(:c) and (select not approved from follow_requests));
select pg_temp.be(:b); select pg_temp.ok('other people can''t see the request', (select count(*) = 0 from follow_requests));
select pg_temp.be(:a); select pg_temp.ok('accepting answers yes', accept_follow(:c)); select pg_temp.ok('accepting works', (select count(*) = 0 from follow_requests) and exists (select 1 from follows where follower = :c and followee = :a));
select pg_temp.be(:c); select pg_temp.ok('now the posts open, and they were told', (select count(*) = 1 from posts where user_id = :a) and pg_temp.told(:c,'follow_accepted') = 1);
select pg_temp.be(:a); delete from follows where follower = :c;
select pg_temp.be(:c); select pg_temp.ok('a removed follower is out again', (select count(*) = 0 from posts where user_id = :a));
insert into follows (followee) values (:a); select pg_temp.be(:a); update privacy_settings set private_profile = false;
select pg_temp.ok('going public lets waiting people in', exists (select 1 from follows where follower = :c and followee = :a) and (select count(*) = 0 from follow_requests));
-- Activity, posts and progress: who sees what
insert into profile_activity (streak, longest_streak, active_days, last_active) values (4, 9, 20, current_date);
insert into posts (id, group_id, user_id, title, kind) values ('d1d1d1d1-0000-0000-0000-000000000002',:g,:a,'A tip','tip');
select pg_temp.be(:b); select pg_temp.ok('activity shows', (select longest_streak = 9 from profile_activity where user_id = :a));
select pg_temp.be(:a); delete from follows where follower = :c; update privacy_settings set activity_to = 'followers', progress_to = 'followers';
select pg_temp.be(:b); select pg_temp.ok('followers only: a follower sees activity and progress', (select count(*) = 1 from profile_activity where user_id = :a) and (select count(*) = 2 from posts where user_id = :a));
select pg_temp.be(:c); select pg_temp.ok('followers only: others see the tip, not the journey or activity', (select count(*) = 0 from profile_activity where user_id = :a) and (select string_agg(title, ',') = 'A tip' from posts where user_id = :a));
select pg_temp.be(:a); update privacy_settings set show_activity = false, posts_to = 'nobody';
select pg_temp.ok('the old switch and the new choice stay in step', (select activity_to = 'nobody' from privacy_settings));
select pg_temp.be(:b); select pg_temp.ok('only me: nobody else sees posts or activity', (select count(*) = 0 from profile_activity where user_id = :a) and (select count(*) = 0 from posts where user_id = :a));
select pg_temp.be(:a); select pg_temp.ok('I still see my own', (select count(*) = 1 from profile_activity where user_id = :a) and (select count(*) = 2 from posts where user_id = :a));
update privacy_settings set activity_to = 'everyone', progress_to = 'everyone', posts_to = 'everyone';
update profiles_public set streak = 7 where user_id = :a; select pg_temp.ok('no streak is left on the open profile row', (select streak = 0 from profiles_public where user_id = :a));
select pg_temp.ok('nobody can read or change someone else''s settings', (select count(*) = 1 from privacy_settings) and pg_temp.refused($$insert into privacy_settings (user_id) values ('b1b1b1b1-0000-0000-0000-000000000002')$$));
-- Files on posts
reset role; insert into storage.objects (bucket_id, name) values ('post-photos', :g||'/'||:a||'/x.jpg'), ('post-photos', :g||'/'||:a||'/loose.jpg'); set local role authenticated;
select pg_temp.be(:b); select pg_temp.ok('a photo opens with its post, a loose file doesn''t', (select count(*) = 1 from storage.objects where bucket_id = 'post-photos' and name like '%a1a1a1a1%'));
select pg_temp.be(:a); update privacy_settings set progress_to = 'nobody';
select pg_temp.be(:b); select pg_temp.ok('hide the post and its photo closes too', (select count(*) = 0 from storage.objects where bucket_id = 'post-photos' and name like '%a1a1a1a1%'));
select pg_temp.be(:a); update privacy_settings set progress_to = 'everyone';
-- Usernames
select pg_temp.ok('reserved names are refused', pg_temp.refused($$update profiles_public set username = 'nutivili_help' where user_id = 'a1a1a1a1-0000-0000-0000-000000000001'$$));
update profiles_public set username = 'zzada2' where user_id = :a;
select pg_temp.ok('a second change within 14 days is refused', pg_temp.refused($$update profiles_public set username = 'zzada3' where user_id = 'a1a1a1a1-0000-0000-0000-000000000001'$$));
select pg_temp.be(:c); select pg_temp.ok('nobody can grab the name just given up', not username_available('zzada') and pg_temp.refused($$update profiles_public set username = 'zzada' where user_id = 'c1c1c1c1-0000-0000-0000-000000000003'$$));
select pg_temp.be(:a); update profiles_public set display_name = 'Zz Ada M', username = 'zzada2' where user_id = :a; select pg_temp.ok('saving the rest of the profile still works', (select display_name = 'Zz Ada M' from profiles_public where user_id = :a));
-- Messages: b follows a (public profile). c is a stranger.
select pg_temp.be(:b); insert into direct_messages (recipient, body) values (:a, 'hello');
select pg_temp.be(:a);
select pg_temp.ok('a public profile''s follower waits in Requests', (select request and unread = 1 from my_chats() where other = :b) and pg_temp.told(:a,'request') = 1);
update privacy_settings set trust_followers = true; select pg_temp.ok('unless followers are let into Chats', (select not request from my_chats() where other = :b));
update privacy_settings set trust_followers = null, private_profile = true; select pg_temp.ok('a private profile''s approved followers go to Chats', (select not request from my_chats() where other = :b));
update privacy_settings set trust_followers = false; select pg_temp.ok('and that can be switched off', (select request from my_chats() where other = :b));
update privacy_settings set trust_followers = null, private_profile = false;
select pg_temp.be(:c); insert into direct_messages (recipient, body) values (:a, 'one');
select pg_temp.ok('the asker knows it is a request', (select (chat_state(:a) ->> 'can')::boolean and not (chat_state(:a) ->> 'trusted')::boolean and chat_state(:a) ->> 'left' = '2'));
select pg_temp.ok('no files before accepting', pg_temp.refused($$insert into direct_messages (recipient, attachment) values ('a1a1a1a1-0000-0000-0000-000000000001', '{"path":"c1c1c1c1-0000-0000-0000-000000000003/a1a1a1a1-0000-0000-0000-000000000001/f.jpg","type":"image/jpeg","name":"f","size":1}')$$)
  and pg_temp.refused($$insert into storage.objects (bucket_id, name) values ('dm-files', 'c1c1c1c1-0000-0000-0000-000000000003/a1a1a1a1-0000-0000-0000-000000000001/f.jpg')$$));
insert into direct_messages (recipient, body) values (:a, 'two'), (:a, 'three'); delete from direct_messages where sender = :c and body = 'two';
select pg_temp.ok('three messages at most, even after deleting one', pg_temp.refused($$insert into direct_messages (recipient, body) values ('a1a1a1a1-0000-0000-0000-000000000001', 'four')$$));
select pg_temp.ok('nobody can accept their own request', pg_temp.refused($$insert into dm_accepts (owner, other) values ('a1a1a1a1-0000-0000-0000-000000000001','c1c1c1c1-0000-0000-0000-000000000003')$$));
select pg_temp.be(:b); select pg_temp.ok('a third person reads none of it', (select count(*) = 0 from direct_messages where sender = :c) and (select count(*) = 0 from my_chats() where other = :c));
select pg_temp.be(:a); update direct_messages set read_at = now() where sender = :c;
select pg_temp.ok('reading a request isn''t shown to them', (select bool_and(read_at is null) from direct_messages where sender = :c));
insert into dm_accepts (other) values (:c); select pg_temp.ok('accepting moves it to Chats', (select not request from my_chats() where other = :c));
select pg_temp.be(:c); insert into direct_messages (recipient, body) values (:a, 'four'); insert into storage.objects (bucket_id, name) values ('dm-files', :c||'/'||:a||'/f.jpg'), ('dm-files', :c||'/'||:a||'/unsent.jpg');
insert into direct_messages (id, recipient, attachment) values ('e1e1e1e1-0000-0000-0000-000000000001', :a, jsonb_build_object('path', :c||'/'||:a||'/f.jpg','type','image/jpeg','name','f','size',1));
select pg_temp.ok('after accepting, messages and files flow, and the reply counts as trusted', (chat_state(:a) ->> 'trusted')::boolean);
select pg_temp.be(:a); select pg_temp.ok('the photo opens for the person it was sent to; one never sent doesn''t', (select count(*) = 1 from storage.objects where bucket_id = 'dm-files' and name like 'c1c1%'));
insert into direct_messages (recipient, body) values (:c, 'hi back');
select pg_temp.be(:c); select pg_temp.ok('someone I wrote to first lands in my Chats', (select not request from my_chats() where other = :a));
select pg_temp.be(:b); select pg_temp.ok('and for nobody else', (select count(*) = 0 from storage.objects where bucket_id = 'dm-files' and name like 'c1c1%'));
select pg_temp.be(:a); insert into dm_seen (other) values (:c); select pg_temp.ok('my unread count clears', (select unread = 0 from my_chats() where other = :c));
insert into dm_hidden (message_id) values ('e1e1e1e1-0000-0000-0000-000000000001');
select pg_temp.ok('delete for me hides it, and its photo, for me', (select count(*) = 0 from direct_messages where id = 'e1e1e1e1-0000-0000-0000-000000000001') and (select count(*) = 0 from storage.objects where bucket_id = 'dm-files' and name like 'c1c1%'));
select pg_temp.be(:c); select pg_temp.ok('but not for them', (select count(*) = 1 from direct_messages where id = 'e1e1e1e1-0000-0000-0000-000000000001'));
select pg_temp.be(:a); insert into dm_cleared (other) values (:c); select pg_temp.ok('deleting the conversation empties my copy', (select count(*) = 0 from my_chats() where other = :c));
select pg_temp.be(:c); select pg_temp.ok('and leaves theirs', (select count(*) >= 4 from direct_messages where :a in (sender, recipient)));
-- Last active
select touch_seen(); select pg_temp.ok('last active is off unless switched on', (chat_state(:a) ->> 'seen') is null);
insert into privacy_settings (show_online) values (true); select touch_seen(); select pg_temp.be(:a); select touch_seen();
select pg_temp.ok('one-sided: still hidden', (chat_state(:c) ->> 'seen') is null);
update privacy_settings set show_online = true; select pg_temp.ok('both on: shown', (chat_state(:c) ->> 'seen') is not null);
select pg_temp.be(:b); select pg_temp.ok('nobody can read the last-active list', pg_temp.refused('select * from presence') and pg_temp.refused('select * from dm_requests') and pg_temp.refused('select setting_of(auth.uid())'));
-- Who can message me
select pg_temp.be(:b); insert into privacy_settings (dm_from) values ('nobody');
select pg_temp.be(:c); select pg_temp.ok('"nobody" means nobody new', pg_temp.refused($$insert into direct_messages (recipient, body) values ('b1b1b1b1-0000-0000-0000-000000000002', 'hey')$$));
select pg_temp.be(:a);
select pg_temp.ok('abuse in a bio is refused', pg_temp.refused($$update profiles_public set bio = 'kys' where user_id = 'a1a1a1a1-0000-0000-0000-000000000001'$$));
-- Blocking
insert into blocks (blocked) values (:c);
select pg_temp.be(:c); select pg_temp.ok('blocked: gone from search, follows and posts', (select count(*) = 0 from find_people('zzada2')) and (select count(*) = 0 from profiles_public where user_id = :a) and (select count(*) = 0 from direct_messages) and pg_temp.refused($$insert into direct_messages (recipient, body) values ('a1a1a1a1-0000-0000-0000-000000000001', 'let me in')$$) and (select count(*) = 0 from follows) and (select count(*) = 0 from posts where user_id = :a) and pg_temp.refused($$insert into follows (followee) values ('a1a1a1a1-0000-0000-0000-000000000001')$$));
-- Signed out
set local role anon; select pg_temp.be('');
select pg_temp.ok('signed out: nothing is readable', pg_temp.refused('select * from find_people()') and pg_temp.refused('select * from posts') and (select count(*) = 0 from follow_requests) and pg_temp.refused('select * from my_chats()') and pg_temp.refused('select * from direct_messages') and pg_temp.refused('select * from profile_activity'));
rollback;
