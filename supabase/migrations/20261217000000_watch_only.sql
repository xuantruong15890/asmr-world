-- =====================================================================
-- Watch-only mode (no account)
--
-- Decided by the app owner on 2026-12-11: anyone, of any age, can tap
-- "Just watch" and browse published pins without signing up. Nothing is
-- collected from watchers: no account (not even an anonymous one), no
-- profile, no stored interests, no tracking.
--
-- What signed-out visitors (the "anon" role) can do after this file:
--  * public_feed(): newest published pins, only safe columns: no user
--    ids, no moderation fields. The author is shown by their public
--    Tingles name only (made up at sign-up, never a real name).
--  * public_pin(): one published pin with its ingredients, steps and
--    reaction COUNTS (never who reacted). Comments are not included.
--  * Read the video / cover files of published pins (so the app can make
--    one-hour links). Nothing else in the media bucket.
--
-- What they still can NOT do: read any table directly (profiles,
-- settings, boards, comments...), call any other database function, or
-- write anything anywhere. This file re-checks that at the end.
--
-- What does NOT change for people who sign up: age gate, grown-up
-- consent for kids 10-12, preset kid comments, reports + auto-hide,
-- moderation, guest limits.
--
-- Run this AFTER 20261216000000_publish_right_away.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Public feed: newest first (no personal ranking for watchers).
-- ---------------------------------------------------------------------
create or replace function public.public_feed(
  p_category public.pin_category default null,
  p_limit int default 20,
  p_offset int default 0
)
returns table (
  id uuid,
  title text,
  description text,
  category public.pin_category,
  video_path text,
  cover_path text,
  video_seconds smallint,
  difficulty public.difficulty,
  time_minutes smallint,
  mess_level smallint,
  tags text[],
  created_at timestamptz,
  author_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.title, p.description, p.category, p.video_path, p.cover_path,
    p.video_seconds, p.difficulty, p.time_minutes, p.mess_level, p.tags,
    p.created_at, pr.display_name
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  where p.status = 'approved'
    and (p_category is null or p.category = p_category)
  order by coalesce(p.approved_at, p.created_at) desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
$$;

-- ---------------------------------------------------------------------
-- 2. One published pin with its recipe. Returns null when the pin is not
--    published (or does not exist), so hidden pins stay hidden.
-- ---------------------------------------------------------------------
create or replace function public.public_pin(p_post_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pin', jsonb_build_object(
      'id', p.id,
      'title', p.title,
      'description', p.description,
      'category', p.category,
      'video_path', p.video_path,
      'cover_path', p.cover_path,
      'video_seconds', p.video_seconds,
      'difficulty', p.difficulty,
      'time_minutes', p.time_minutes,
      'mess_level', p.mess_level,
      'tags', to_jsonb(p.tags),
      'created_at', p.created_at,
      'author_name', pr.display_name
    ),
    'ingredients', coalesce((
      select jsonb_agg(jsonb_build_object('position', i.position, 'name', i.name, 'amount', i.amount)
                       order by i.position)
      from public.post_ingredients i
      where i.post_id = p.id
    ), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object('position', s.position, 'body', s.body) order by s.position)
      from public.post_steps s
      where s.post_id = p.id
    ), '[]'::jsonb),
    'reactions', jsonb_build_object(
      'heart', (select count(*) from public.reactions r where r.post_id = p.id and r.kind = 'heart'),
      'sparkle', (select count(*) from public.reactions r where r.post_id = p.id and r.kind = 'sparkle'),
      'made_it', (select count(*) from public.reactions r where r.post_id = p.id and r.kind = 'made_it')
    )
  )
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  where p.id = p_post_id
    and p.status = 'approved';
$$;

-- ---------------------------------------------------------------------
-- 3. Media files of published pins only.
-- ---------------------------------------------------------------------
create or replace function public.is_published_media(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts p
    where (p.video_path = p_name or p.cover_path = p_name)
      and p.status = 'approved'
  );
$$;

drop policy if exists "Watchers see media of published pins" on storage.objects;
create policy "Watchers see media of published pins"
  on storage.objects for select to anon
  using (bucket_id = 'pin-media' and public.is_published_media(name));

-- ---------------------------------------------------------------------
-- 4. Lock everything else for signed-out visitors.
-- ---------------------------------------------------------------------
-- No table or sequence access at all (now and for tables made later).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke all on functions from anon;

-- Database functions are callable by everyone ("public") by default. Take
-- that away from signed-out visitors, but keep exactly what signed-in
-- users and the server already had.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      -- skip functions that belong to extensions
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    if has_function_privilege('authenticated', f.sig, 'execute') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    if has_function_privilege('service_role', f.sig, 'execute') then
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end
$$;

-- The only doors open to watchers.
grant execute on function public.public_feed(public.pin_category, int, int) to anon, authenticated, service_role;
grant execute on function public.public_pin(uuid) to anon, authenticated, service_role;
grant execute on function public.is_published_media(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 5. Self-check: stop with an error if anon can still write anywhere in
--    public, or call anything except the three functions above.
-- ---------------------------------------------------------------------
do $$
declare
  bad text;
begin
  select string_agg(c.relname || ':' || priv, ', ')
    into bad
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) as priv
  where n.nspname = 'public'
    and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and has_table_privilege('anon', c.oid, priv);
  if bad is not null then
    raise exception 'anon still has table access: %', bad;
  end if;

  select string_agg(p.oid::regprocedure::text, ', ')
    into bad
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prokind = 'f'
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    and has_function_privilege('anon', p.oid, 'execute')
    and p.proname not in ('public_feed', 'public_pin', 'is_published_media');
  if bad is not null then
    raise exception 'anon can still call: %', bad;
  end if;
end
$$;
