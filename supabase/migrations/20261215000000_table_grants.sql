-- Table access for signed-in users and the server.
--
-- Newer Supabase projects no longer give the app's roles automatic access to
-- new tables (they only get truncate/references/trigger). The earlier
-- migrations assumed the old behaviour, so every read or write from the app
-- failed with "permission denied for table ...". This grants the normal
-- access and then puts back every restriction the earlier files set.
-- Row level security still decides which rows each person can see or change.

-- 1. Normal access for signed-in users (guests included) and the server.
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- 2. Put the restrictions back (same as the earlier migrations).
-- Signed-out visitors get nothing.
revoke all on all tables in schema public from anon;

-- account_settings: read own; only a few harmless columns are editable.
revoke insert, update, delete on public.account_settings from authenticated;
grant update (watching_style, sounds_enabled) on public.account_settings to authenticated;

-- Server-only tables.
revoke all on public.parental_consents from authenticated;
revoke all on public.moderators from authenticated;
revoke all on public.parent_consent_links from authenticated;
revoke all on public.premium_purchases from authenticated;

-- posts: the app may not change moderation fields.
revoke update on public.posts from authenticated;
grant update (title, description, category, video_path, cover_path, video_seconds,
              difficulty, time_minutes, mess_level, tags)
  on public.posts to authenticated;

-- 3. Tables added later get the same normal access. Any restriction a new
--    table needs must still be written in its own migration.
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to authenticated, service_role;
