-- Run on a private copy only. Every line must end in t.
begin;
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000a1','blk-a@test'),('00000000-0000-4000-8000-0000000000a2','blk-b@test'),('00000000-0000-4000-8000-0000000000a3','blk-c@test');
insert into public.blocks (blocker, blocked) values ('00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a2');
create function pg_temp.ask(role text, me text) returns boolean language plpgsql as $$ begin
  perform set_config('request.jwt.claims', case when role is null then '' else json_build_object('role', role, 'sub', me)::text end, true); perform set_config('request.jwt.claim.sub', coalesce(me, ''), true);
  return public.is_blocked('00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a2'); end $$;
select 'the person who blocked gets the answer: ' || pg_temp.ask('authenticated','00000000-0000-4000-8000-0000000000a1');
select 'so does the blocked person''s own check: ' || pg_temp.ask('authenticated','00000000-0000-4000-8000-0000000000a2');
select 'a stranger learns nothing: ' || (not pg_temp.ask('authenticated','00000000-0000-4000-8000-0000000000a3'));
select 'someone not signed in learns nothing: ' || (not pg_temp.ask('anon', null));
select 'the server still gets the answer: ' || pg_temp.ask(null, null);
rollback;
