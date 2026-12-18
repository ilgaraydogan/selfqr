-- Local test only: emulate what Neon's Data API provides.
create role anonymous nologin;
create role authenticated nologin;
create schema if not exists auth;
create or replace function auth.user_id() returns text language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true), '')::json->>'sub'
$$;
grant usage on schema auth, public to anonymous, authenticated;
grant execute on function auth.user_id() to anonymous, authenticated;
