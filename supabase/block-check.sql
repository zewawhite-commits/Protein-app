-- "Is there a block between these two people?" now only answers for the person asking. Before, anyone could ask about any
-- two people, signed in or not. Every rule that uses it already asks about the caller. The server itself still gets the real answer.
-- Safe to run more than once. Changes one function; touches no data.
create or replace function public.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select case
    when coalesce(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'role', '') = 'anon' then false
    when auth.uid() is not null and auth.uid() is distinct from a and auth.uid() is distinct from b then false
    else exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
  end;
$$;
