-- テストとデモ専用。Supabase が用意するロール・スキーマの最小限の代用品（本番では使わない）
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
create schema storage; create table storage.buckets(id text primary key, name text, public boolean);
create publication supabase_realtime;
-- Supabase の初期設定と同じく、新しい表・関数を既定で公開しておく（マイグレーション側で閉じられるか試すため）
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
