\set ON_ERROR_STOP on
-- Helper to act as a Data API request
create or replace function pg_temp.as_user(sub text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', sub, 'role', 'authenticated')::text, false);
end $$;

-- 1) Anonymous cannot read the table
set role anonymous;
select set_config('request.jwt.claims', '', false);
do $$ begin
  perform * from public.qr_codes;
  raise exception 'FAIL: anonymous could read qr_codes';
exception when insufficient_privilege then raise notice 'OK 1: anonymous cannot read qr_codes';
end $$;
reset role;

-- 2) Owner claims, stranger cannot
set role authenticated;
select pg_temp.as_user('alice');
select public.selfqr_claim_owner() as alice_claim;  -- owner
select pg_temp.as_user('mallory');
select public.selfqr_claim_owner() as mallory_claim; -- not_owner

-- 3) Stranger cannot insert
do $$ begin
  insert into public.qr_codes (name, type, payload) values ('x','url','{"url":"https://evil"}');
  raise exception 'FAIL: stranger inserted';
exception when insufficient_privilege then raise notice 'OK 3: stranger cannot insert (RLS)';
end $$;

-- 4) Owner inserts with limit 2
select pg_temp.as_user('alice');
insert into public.qr_codes (code, name, type, payload, max_uses)
values ('test1', 'Test', 'url', '{"url":"https://ilgaraydogan.com"}', 2);
insert into public.qr_codes (code, name, type, payload, expires_at)
values ('old1', 'Old', 'url', '{"url":"https://example.com"}', now() - interval '1 hour');
select count(*) as owner_sees from public.qr_codes;

-- 5) Stranger sees nothing
select pg_temp.as_user('mallory');
select count(*) as stranger_sees from public.qr_codes;
reset role;

-- 6) Anonymous resolve: ok, ok, limit_reached; expired; not_found
set role anonymous;
select set_config('request.jwt.claims', '', false);
select public.selfqr_resolve('test1')->>'status' as r1;
select public.selfqr_resolve('test1')->>'status' as r2;
select public.selfqr_resolve('test1')->>'status' as r3;
select public.selfqr_resolve('old1')->>'status'  as r4;
select public.selfqr_resolve('nope')->>'status'  as r5;
reset role;
select code, scan_count from public.qr_codes order by code;

-- 7) Owner edits target, resolves again after raising limit
set role authenticated;
select pg_temp.as_user('alice');
update public.qr_codes set payload = '{"url":"https://github.com"}', max_uses = null where code = 'test1';
reset role;
set role anonymous;
select set_config('request.jwt.claims', '', false);
select public.selfqr_resolve('test1') as r6;
reset role;
