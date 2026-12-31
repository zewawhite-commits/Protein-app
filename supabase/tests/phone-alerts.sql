-- Run on a scratch database after the other files and phone-alerts. Prints t for every line.
\set ON_ERROR_STOP 0
\set QUIET 1
\pset tuples_only on
begin;
insert into auth.users values ('eeeeeeee-0000-0000-0000-00000000000e','push@x');
insert into push_subscriptions values ('https://fcm.googleapis.com/x','eeeeeeee-0000-0000-0000-00000000000e','k','a');
create function pg_temp.fails(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-00000000000e', true) is not null;
select 'people can''t read phone addresses: ' || pg_temp.fails('select * from push_subscriptions');
select 'or add one: ' || pg_temp.fails($$insert into push_subscriptions values ('https://x','eeeeeeee-0000-0000-0000-00000000000e','k','a')$$);
reset role;
delete from auth.users where id = 'eeeeeeee-0000-0000-0000-00000000000e';
select 'deleting an account removes its phones: ' || (count(*) = 0) from push_subscriptions where endpoint = 'https://fcm.googleapis.com/x';
rollback;
