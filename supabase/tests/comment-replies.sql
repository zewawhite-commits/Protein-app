-- Run on a scratch database after local-supabase-stub, social, recipes-messages, follows, privacy-messaging and comment-replies. Prints t for every line.
\set ON_ERROR_STOP 0
\set QUIET 1
\pset tuples_only on
insert into auth.users values ('aaaaaaaa-0000-0000-0000-000000000000','a@x'),('bbbbbbbb-0000-0000-0000-000000000000','b@x'),('cccccccc-0000-0000-0000-000000000000','c@x'),('dddddddd-0000-0000-0000-000000000000','d@x');
insert into group_members (group_id, user_id) select '00000000-0000-0000-0000-00000000c0de', id from auth.users where email in ('a@x','b@x','c@x');
insert into posts (id, group_id, user_id, title) values ('11111111-0000-0000-0000-000000000000','00000000-0000-0000-0000-00000000c0de','aaaaaaaa-0000-0000-0000-000000000000','Lunch'),('11111111-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000c0de','aaaaaaaa-0000-0000-0000-000000000000','Dinner');
create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, false) $$;
create function pg_temp.fails(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;
set role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000000');
insert into comments (id, post_id, user_id, body) values ('c1000000-0000-0000-0000-000000000000','11111111-0000-0000-0000-000000000000','bbbbbbbb-0000-0000-0000-000000000000','Nice');
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000000');
insert into comments (id, post_id, user_id, body, parent_id) values ('c2000000-0000-0000-0000-000000000000','11111111-0000-0000-0000-000000000000','cccccccc-0000-0000-0000-000000000000','Agreed','c1000000-0000-0000-0000-000000000000');
select 'reply saved: ' || (count(*) = 1) from comments where parent_id is not null;
select 'reply on another post refused: ' || pg_temp.fails($$insert into comments (post_id, user_id, body, parent_id) values ('11111111-0000-0000-0000-000000000002','cccccccc-0000-0000-0000-000000000000','x','c1000000-0000-0000-0000-000000000000')$$);
insert into comment_likes (comment_id) values ('c1000000-0000-0000-0000-000000000000');
select 'liking twice refused: ' || pg_temp.fails($$insert into comment_likes (comment_id) values ('c1000000-0000-0000-0000-000000000000')$$);
select 'liking as someone else refused: ' || pg_temp.fails($$insert into comment_likes (comment_id, user_id) values ('c1000000-0000-0000-0000-000000000000','aaaaaaaa-0000-0000-0000-000000000000')$$);
delete from comments where id = 'c1000000-0000-0000-0000-000000000000';
select 'can''t delete someone else''s comment: ' || (count(*) = 2) from comments;
insert into reports (target_type, target_id, target_user, category) values ('comment','c1000000-0000-0000-0000-000000000000','bbbbbbbb-0000-0000-0000-000000000000','spam');
delete from comment_likes; insert into comment_likes (comment_id) values ('c1000000-0000-0000-0000-000000000000');
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000000');
select 'commenter hears of the reply, and of the like once: ' || (string_agg(kind, ',' order by kind) = 'like,reply') from notifications;
delete from comment_likes;
select 'can''t remove someone else''s like: ' || (count(*) = 1) from comment_likes;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000000');
select 'post owner hears of both comments: ' || (count(*) = 2) from notifications where kind = 'comment';
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000000');
select 'outsider sees no comments or likes: ' || ((select count(*) from comments) + (select count(*) from comment_likes) = 0);
select 'outsider can''t like: ' || pg_temp.fails($$insert into comment_likes (comment_id) values ('c1000000-0000-0000-0000-000000000000')$$);
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000000');
insert into blocks (blocked) values ('cccccccc-0000-0000-0000-000000000000');
select 'blocked person''s reply and like are hidden: ' || ((select count(*) from comments) = 1 and (select count(*) from comment_likes) = 0);
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000000');
delete from comments where id = 'c1000000-0000-0000-0000-000000000000';
reset role;
select 'deleting a comment takes its replies and likes: ' || ((select count(*) from comments) + (select count(*) from comment_likes) = 0);
set role anon; select 'signed-out visitors can''t read likes: ' || pg_temp.fails('select 1 from comment_likes');
