-- =====================================================================
-- ASMR World: MVP features (step 3)
--  * Preset comment phrases (kids may only send these, word for word)
--  * Parent consent request for kid accounts
--  * Personalised "For You" feed and tag / text search
--  * Moderators who approve or reject pending pins and comments
-- Run this AFTER 20261211000000_initial_schema.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Preset comment phrases
-- ---------------------------------------------------------------------
create table public.comment_presets (
  key text primary key,
  body text not null,
  sort_order smallint not null default 0
);

insert into public.comment_presets (key, body, sort_order) values
  ('so_pretty', 'So pretty! 💖', 1),
  ('love_colors', 'I love the colors! 🌈', 2),
  ('so_satisfying', 'So satisfying! ✨', 3),
  ('will_try', 'I''m going to try this! 🧪', 4),
  ('made_it', 'I made it too! 🎉', 5),
  ('great_tutorial', 'Great tutorial, thank you! 🙏', 6),
  ('cute', 'Sooo cute! 🥰', 7),
  ('amazing_sound', 'Amazing sound! 🎧', 8);

alter table public.comment_presets enable row level security;
create policy "Anyone signed in can read comment presets"
  on public.comment_presets for select to authenticated
  using (true);

-- Kids: preset phrase only, and the text must be exactly that phrase.
-- Teens: free text (pending until moderated), or a preset.
drop policy "Allowed users write pending comments" on public.comments;
create policy "Allowed users write pending comments"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and status = 'pending'
    and public.can_participate()
    and public.can_view_post(post_id)
    and (
      (
        preset_key is not null
        and exists (
          select 1 from public.comment_presets cp
          where cp.key = preset_key and cp.body = comments.body
        )
      )
      or (preset_key is null and not public.is_kid())
    )
  );

-- ---------------------------------------------------------------------
-- Moderators
-- Add a moderator in the Supabase SQL editor with:
--   insert into public.moderators (user_id) values ('<user id from Authentication>');
-- ---------------------------------------------------------------------
create table public.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.moderators enable row level security;
-- No policies: the app cannot read or change this list directly.
revoke all on public.moderators from authenticated;

create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.moderators m where m.user_id = (select auth.uid())
  );
$$;

-- Moderators can see everything waiting for review (and the recipe / media of it).
create or replace function public.can_view_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts p
    where p.id = p_post_id
      and (
        p.author_id = (select auth.uid())
        or (p.status = 'approved' and not public.is_blocked(p.author_id))
        or public.is_moderator()
      )
  );
$$;

create policy "Moderators see all posts"
  on public.posts for select to authenticated
  using (public.is_moderator());
create policy "Moderators see all comments"
  on public.comments for select to authenticated
  using (public.is_moderator());
create policy "Moderators see all media"
  on storage.objects for select to authenticated
  using (bucket_id = 'pin-media' and public.is_moderator());

create or replace function public.moderate_post(
  p_post_id uuid,
  p_status public.moderation_status,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do this';
  end if;
  update public.posts
     set status = p_status,
         rejection_reason = case when p_status = 'approved' then null else p_reason end,
         approved_at = case when p_status = 'approved' then now() else null end
   where id = p_post_id;
end;
$$;

create or replace function public.moderate_comment(
  p_comment_id uuid,
  p_status public.moderation_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do this';
  end if;
  update public.comments set status = p_status where id = p_comment_id;
end;
$$;

revoke execute on function public.moderate_post(uuid, public.moderation_status, text) from public, anon;
revoke execute on function public.moderate_comment(uuid, public.moderation_status) from public, anon;
grant execute on function public.moderate_post(uuid, public.moderation_status, text) to authenticated;
grant execute on function public.moderate_comment(uuid, public.moderation_status) to authenticated;

-- ---------------------------------------------------------------------
-- Parent consent request (kid accounts)
-- Kids sign up with a grown-up's email. This records that email as the
-- consent contact. A consent provider or an Edge Function then emails the
-- parent and, once they verify, sets account_settings.parent_consent to
-- 'approved' with the service role. (Not wired up yet: see README.)
-- ---------------------------------------------------------------------
create or replace function public.request_parent_consent()
returns public.consent_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_status public.consent_status;
begin
  select s.parent_consent into v_status
    from public.account_settings s
   where s.id = v_uid and s.account_type = 'kid';

  if v_status is null then
    return 'not_needed';
  end if;

  select u.email into v_email from auth.users u where u.id = v_uid;
  if v_email is null then
    raise exception 'No email on this account';
  end if;

  insert into public.parental_consents (child_id, parent_email)
  values (v_uid, v_email)
  on conflict (child_id) do update set parent_email = excluded.parent_email;

  return v_status;
end;
$$;

revoke execute on function public.request_parent_consent() from public, anon;
grant execute on function public.request_parent_consent() to authenticated;

-- ---------------------------------------------------------------------
-- Feed and search. Both run with the caller's permissions (security
-- invoker), so row level security still hides pending, rejected and
-- blocked users' pins. Moderators use the moderation screen instead.
-- ---------------------------------------------------------------------

-- For You: pins that match the user's interests first, then newest.
-- p_category filters to one category (slime / squishy / asmr) or null for all.
create or replace function public.feed_for_you(
  p_category public.pin_category default null,
  p_limit int default 20,
  p_offset int default 0
)
returns setof public.posts
language sql
stable
set search_path = ''
as $$
  select p.*
  from public.posts p
  left join lateral (
    select count(*) as matches
    from public.post_interests pi
    join public.profile_interests mine
      on mine.interest_slug = pi.interest_slug
     and mine.profile_id = (select auth.uid())
    where pi.post_id = p.id
  ) m on true
  where p.status = 'approved'
    and (p_category is null or p.category = p_category)
  order by
    -- Interest matches count like being one week newer each.
    extract(epoch from coalesce(p.approved_at, p.created_at)) / 604800.0 + coalesce(m.matches, 0) desc,
    p.created_at desc
  limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

-- Search by tag, interest, title or ingredient. "#glitter" searches the tag only.
create or replace function public.search_posts(
  p_query text,
  p_limit int default 30,
  p_offset int default 0
)
returns setof public.posts
language sql
stable
set search_path = ''
as $$
  with q as (
    select
      lower(trim(both '#' from trim(p_query))) as term,
      left(trim(p_query), 1) = '#' as tag_only
  )
  select p.*
  from public.posts p, q
  where p.status = 'approved'
    and q.term <> ''
    and (
      q.term = any (p.tags)
      or exists (
        select 1 from public.post_interests pi
        where pi.post_id = p.id and pi.interest_slug = replace(q.term, ' ', '-')
      )
      or (
        not q.tag_only
        and (
          p.title ilike '%' || q.term || '%'
          or exists (
            select 1 from public.post_ingredients i
            where i.post_id = p.id and lower(i.name) like '%' || q.term || '%'
          )
        )
      )
    )
  order by (q.term = any (p.tags)) desc, p.created_at desc
  limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

-- Most used tags on approved pins, for the Search screen chips.
create or replace function public.popular_tags(p_limit int default 12)
returns table (tag text, uses bigint)
language sql
stable
set search_path = ''
as $$
  select t.tag, count(*) as uses
  from public.posts p, unnest(p.tags) as t(tag)
  where p.status = 'approved'
  group by t.tag
  order by uses desc, t.tag
  limit least(greatest(p_limit, 1), 30);
$$;

-- Tags are stored lower-case without '#', at most 10 per pin.
alter table public.posts
  add constraint posts_tags_limit check (cardinality(tags) <= 10);
