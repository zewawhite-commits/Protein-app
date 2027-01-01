-- Who can reach the library's table. Run on a private copy after supabase/wellness.sql. Everything is rolled back.
begin;
insert into public.wellness_articles (id, draft) values ('test-draft', '{"id":"test-draft"}');
do $$ declare r text; begin
  foreach r in array array['anon','authenticated'] loop
    execute format('set local role %I', r);
    begin perform 1 from public.wellness_articles; raise exception 'FAIL % can read', r; exception when insufficient_privilege then null; end;
    begin insert into public.wellness_articles (id) values ('x1'); raise exception 'FAIL % can add', r; exception when insufficient_privilege then null; end;
    begin update public.wellness_articles set hidden = true; raise exception 'FAIL % can change', r; exception when insufficient_privilege then null; end;
    begin delete from public.wellness_articles; raise exception 'FAIL % can delete', r; exception when insufficient_privilege then null; end;
    reset role;
  end loop;
  set local role service_role;
  if not exists (select 1 from public.wellness_articles where id = 'test-draft') then raise exception 'FAIL the server cannot read'; end if;
  insert into public.wellness_articles (id, live) values ('test-live', '{}') on conflict (id) do update set live = excluded.live;
  reset role;
  begin insert into public.wellness_articles (id) values ('../bad'); raise exception 'FAIL bad address allowed'; exception when check_violation then null; end;
  begin insert into public.wellness_articles (id, live) values ('bad-json', '[1]'); raise exception 'FAIL a list allowed'; exception when check_violation then null; end;
  raise notice 'PASS wellness table: server only';
end $$;
rollback;
