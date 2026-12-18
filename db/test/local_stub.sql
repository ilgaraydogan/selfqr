-- Local test only: emulate what Neon's Data API provides.
do $$ begin create role anonymous nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create or replace function auth.user_id() returns text language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true), '')::json->>'sub'
$$;
grant usage on schema auth, public to anonymous, authenticated;
grant execute on function auth.user_id() to anonymous, authenticated;
