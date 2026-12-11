-- =====================================================================
-- ASMR World: initial schema
-- Core tables for profiles, interests, pins (posts) with recipe
-- ingredients and steps, reactions (likes), boards (saves), comments,
-- reports and blocks. Row level security is ON for every table.
--
-- Safety rules from the v1 spec built in here:
--  * Account type (kid 10-12 / teen 13+) is set by the server at sign-up
--    and cannot be changed by the app.
--  * Kid accounts cannot post, comment or save until a parent approves.
--  * Every new pin and comment starts as "pending" and is only shown to
--    others once a moderator (or the AI check, for teens) approves it.
--  * Kid boards are always private. Parent emails are never readable by
--    the app.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.account_type as enum ('kid', 'teen');
create type public.consent_status as enum ('not_needed', 'pending', 'approved', 'revoked');
create type public.watching_style as enum ('quick', 'step_by_step');
create type public.moderation_status as enum ('pending', 'approved', 'rejected', 'removed');
create type public.pin_category as enum ('slime', 'squishy', 'asmr', 'other');
create type public.difficulty as enum ('easy', 'medium', 'hard');
create type public.reaction_kind as enum ('heart', 'sparkle', 'made_it');
create type public.report_target as enum ('post', 'comment', 'profile');
create type public.report_reason as enum (
  'unsafe', 'mean_or_bullying', 'personal_info', 'spam', 'not_slime_or_asmr', 'other'
);
create type public.report_status as enum ('open', 'actioned', 'dismissed');

-- ---------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Profiles (public part: what other users may see)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null unique
    check (char_length(display_name) between 3 and 24 and display_name ~ '^[A-Za-z0-9_]+$'),
  -- Sticker avatar recipe, e.g. {"base":"blob","color":"pink","sticker":"star"}. Never a face photo.
  avatar jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Account settings (private part: only the owner can read)
-- Created automatically by the sign-up trigger below.
-- ---------------------------------------------------------------------
create table public.account_settings (
  id uuid primary key references auth.users (id) on delete cascade,
  account_type public.account_type not null,
  -- For kids only the birth year is kept (spec: data retention).
  birth_year smallint not null check (birth_year between 1900 and 2100),
  parent_consent public.consent_status not null default 'not_needed',
  watching_style public.watching_style not null default 'step_by_step',
  sounds_enabled boolean not null default false,
  premium_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger account_settings_updated_at
  before update on public.account_settings
  for each row execute function public.set_updated_at();

-- Parent contact for kid accounts. No app access at all: only the server
-- (service role / consent provider webhook) reads or writes this table.
create table public.parental_consents (
  child_id uuid primary key references auth.users (id) on delete cascade,
  parent_email text not null,
  provider text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Interests
-- ---------------------------------------------------------------------
create table public.interests (
  slug text primary key,
  label text not null,
  sort_order smallint not null default 0
);

insert into public.interests (slug, label, sort_order) values
  ('fluffy-slime', 'Fluffy slime', 1),
  ('clear-slime', 'Clear slime', 2),
  ('butter-slime', 'Butter slime', 3),
  ('crunchy-slime', 'Crunchy slime', 4),
  ('squishies', 'Squishies', 5),
  ('paper-squishies', 'Paper squishies', 6),
  ('asmr-sounds', 'ASMR sounds', 7),
  ('satisfying-clips', 'Satisfying clips', 8),
  ('glitter-and-charms', 'Glitter and charms', 9),
  ('easy-for-beginners', 'Easy for beginners', 10);

create table public.profile_interests (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  interest_slug text not null references public.interests (slug) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, interest_slug)
);

-- ---------------------------------------------------------------------
-- Posts (pins) with recipe ingredients and steps
-- ---------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  description text check (char_length(description) <= 500),
  category public.pin_category not null,
  -- Paths inside the "pin-media" storage bucket.
  video_path text,
  cover_path text,
  video_seconds smallint check (video_seconds between 1 and 90),
  difficulty public.difficulty not null default 'easy',
  time_minutes smallint check (time_minutes between 1 and 600),
  mess_level smallint check (mess_level between 1 and 3),
  tags text[] not null default '{}',
  status public.moderation_status not null default 'pending',
  rejection_reason text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index posts_feed_idx on public.posts (status, created_at desc);
create index posts_author_idx on public.posts (author_id);
create index posts_category_idx on public.posts (category);
create index posts_tags_idx on public.posts using gin (tags);

create trigger posts_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

create table public.post_ingredients (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null check (position >= 1),
  name text not null check (char_length(name) between 1 and 80),
  amount text check (char_length(amount) <= 40),
  unique (post_id, position)
);

create index post_ingredients_name_idx on public.post_ingredients (lower(name));

create table public.post_steps (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null check (position >= 1),
  body text not null check (char_length(body) between 1 and 300),
  unique (post_id, position)
);

create table public.post_interests (
  post_id uuid not null references public.posts (id) on delete cascade,
  interest_slug text not null references public.interests (slug) on delete cascade,
  primary key (post_id, interest_slug)
);

-- ---------------------------------------------------------------------
-- Reactions (the spec's fixed "likes": heart, sparkle, I made it!)
-- ---------------------------------------------------------------------
create table public.reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.reaction_kind not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);

create index reactions_user_idx on public.reactions (user_id);

-- ---------------------------------------------------------------------
-- Boards (saves)
-- ---------------------------------------------------------------------
create table public.boards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  is_private boolean not null default true,
  -- Premium: download this board for offline use.
  offline_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index boards_owner_idx on public.boards (owner_id);

create trigger boards_updated_at
  before update on public.boards
  for each row execute function public.set_updated_at();

create table public.board_pins (
  board_id uuid not null references public.boards (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (board_id, post_id)
);

create index board_pins_post_idx on public.board_pins (post_id);

-- ---------------------------------------------------------------------
-- Comments
-- ---------------------------------------------------------------------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  -- Kid accounts send a preset phrase key; teens send filtered free text.
  preset_key text,
  body text not null check (char_length(body) between 1 and 300),
  status public.moderation_status not null default 'pending',
  created_at timestamptz not null default now()
);

create index comments_post_idx on public.comments (post_id, created_at);

-- ---------------------------------------------------------------------
-- Reports and blocks
-- ---------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.report_target not null,
  target_id uuid not null,
  reason public.report_reason not null,
  details text check (char_length(details) <= 500),
  status public.report_status not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index reports_open_idx on public.reports (status, created_at);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- ---------------------------------------------------------------------
-- Permission helpers (security definer so policies can read private rows)
-- ---------------------------------------------------------------------

-- True when the signed-in user may post, comment and save:
-- teens always; kids only after a parent approved.
create or replace function public.can_participate()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.account_settings s
    where s.id = (select auth.uid())
      and (s.account_type = 'teen' or s.parent_consent = 'approved')
  );
$$;

create or replace function public.is_kid()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.account_settings s
    where s.id = (select auth.uid())
      and s.account_type = 'kid'
  );
$$;

-- True when either user has blocked the other.
create or replace function public.is_blocked(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = other)
       or (b.blocker_id = other and b.blocked_id = (select auth.uid()))
  );
$$;

-- True when the signed-in user can see this post.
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
      )
  );
$$;

create or replace function public.owns_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post_id and p.author_id = (select auth.uid())
  );
$$;

create or replace function public.owns_board(p_board_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.boards b
    where b.id = p_board_id and b.owner_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------
-- Sign-up trigger: create private account settings from the birth year
-- the app sends as user metadata (options.data.birth_year at sign-up).
-- Under 10 is refused. 10-12 = kid (needs parent consent), 13+ = teen.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_birth_year int := nullif(new.raw_user_meta_data ->> 'birth_year', '')::int;
  v_age int;
begin
  if v_birth_year is null then
    raise exception 'birth_year is required at sign-up';
  end if;

  -- Birth year only, so age can be off by one; round down to stay safe.
  v_age := extract(year from now())::int - v_birth_year - 1;

  if v_age < 10 then
    raise exception 'ASMR World is for ages 10 and up';
  end if;

  insert into public.account_settings (id, account_type, birth_year, parent_consent)
  values (
    new.id,
    case when v_age < 13 then 'kid'::public.account_type else 'teen'::public.account_type end,
    v_birth_year,
    case when v_age < 13 then 'pending'::public.consent_status else 'not_needed'::public.consent_status end
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.account_settings enable row level security;
alter table public.parental_consents enable row level security;
alter table public.interests enable row level security;
alter table public.profile_interests enable row level security;
alter table public.posts enable row level security;
alter table public.post_ingredients enable row level security;
alter table public.post_steps enable row level security;
alter table public.post_interests enable row level security;
alter table public.reactions enable row level security;
alter table public.boards enable row level security;
alter table public.board_pins enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;

-- Signed-out visitors get nothing.
revoke all on all tables in schema public from anon;

-- profiles
create policy "See profiles of people you have not blocked"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or not public.is_blocked(id));
create policy "Users create their own profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "Users edit their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- account_settings: read own; only a few harmless columns are editable.
create policy "Users read their own settings"
  on public.account_settings for select to authenticated
  using (id = (select auth.uid()));
create policy "Users edit their own settings"
  on public.account_settings for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
revoke insert, update, delete on public.account_settings from authenticated;
grant update (watching_style, sounds_enabled) on public.account_settings to authenticated;

-- parental_consents: no policies = no app access (server only).
revoke all on public.parental_consents from authenticated;

-- interests: readable list.
create policy "Anyone signed in can read interests"
  on public.interests for select to authenticated
  using (true);

-- profile_interests: private to the owner (used only to rank their own feed).
create policy "Users manage their own interests"
  on public.profile_interests for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

-- posts
create policy "See approved posts, and your own"
  on public.posts for select to authenticated
  using (
    author_id = (select auth.uid())
    or (status = 'approved' and not public.is_blocked(author_id))
  );
create policy "Allowed users create pending posts"
  on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and status = 'pending'
    and public.can_participate()
  );
create policy "Authors edit their own posts"
  on public.posts for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
create policy "Authors delete their own posts"
  on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));
-- The app may not change moderation fields.
revoke update on public.posts from authenticated;
grant update (title, description, category, video_path, cover_path, video_seconds,
              difficulty, time_minutes, mess_level, tags)
  on public.posts to authenticated;

-- post_ingredients / post_steps / post_interests follow their post.
create policy "See ingredients of visible posts"
  on public.post_ingredients for select to authenticated
  using (public.can_view_post(post_id));
create policy "Authors manage ingredients"
  on public.post_ingredients for all to authenticated
  using (public.owns_post(post_id))
  with check (public.owns_post(post_id));

create policy "See steps of visible posts"
  on public.post_steps for select to authenticated
  using (public.can_view_post(post_id));
create policy "Authors manage steps"
  on public.post_steps for all to authenticated
  using (public.owns_post(post_id))
  with check (public.owns_post(post_id));

create policy "See interests of visible posts"
  on public.post_interests for select to authenticated
  using (public.can_view_post(post_id));
create policy "Authors manage post interests"
  on public.post_interests for all to authenticated
  using (public.owns_post(post_id))
  with check (public.owns_post(post_id));

-- reactions
create policy "See reactions on visible posts"
  on public.reactions for select to authenticated
  using (public.can_view_post(post_id));
create policy "Allowed users react to visible posts"
  on public.reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.can_participate()
    and public.can_view_post(post_id)
  );
create policy "Users remove their own reactions"
  on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- boards: kid boards are always private.
create policy "See your own boards and public boards"
  on public.boards for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (not is_private and not public.is_blocked(owner_id))
  );
create policy "Allowed users create boards"
  on public.boards for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and public.can_participate()
    and (is_private or not public.is_kid())
  );
create policy "Owners edit their boards"
  on public.boards for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (is_private or not public.is_kid()));
create policy "Owners delete their boards"
  on public.boards for delete to authenticated
  using (owner_id = (select auth.uid()));

-- board_pins
create policy "See pins of boards you can see"
  on public.board_pins for select to authenticated
  using (
    exists (
      select 1 from public.boards b
      where b.id = board_id
        and (b.owner_id = (select auth.uid()) or not b.is_private)
    )
    and public.can_view_post(post_id)
  );
create policy "Owners save pins to their boards"
  on public.board_pins for insert to authenticated
  with check (public.owns_board(board_id) and public.can_view_post(post_id));
create policy "Owners remove pins from their boards"
  on public.board_pins for delete to authenticated
  using (public.owns_board(board_id));

-- comments
create policy "See approved comments on visible posts, and your own"
  on public.comments for select to authenticated
  using (
    author_id = (select auth.uid())
    or (
      status = 'approved'
      and public.can_view_post(post_id)
      and not public.is_blocked(author_id)
    )
  );
create policy "Allowed users write pending comments"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and status = 'pending'
    and public.can_participate()
    and public.can_view_post(post_id)
    -- Kids may only send preset phrases.
    and (preset_key is not null or not public.is_kid())
  );
create policy "Authors delete their own comments"
  on public.comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- reports: anyone signed in can report; you only see your own reports.
create policy "Users file reports"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open');
create policy "Users see their own reports"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));

-- blocks
create policy "Users manage their own blocks"
  on public.blocks for all to authenticated
  using (blocker_id = (select auth.uid()))
  with check (blocker_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Storage: private bucket for pin videos and covers.
-- Files go in a folder named after the uploader's user id:
--   pin-media/<user id>/<file>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'pin-media',
  'pin-media',
  false,
  104857600, -- 100 MB
  array['video/mp4', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "Allowed users upload to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'pin-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.can_participate()
  );
create policy "Users manage files in their own folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'pin-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
-- Media is readable by its uploader, or by others only once the pin using it is visible
-- (so a kid's video stays hidden until it is approved).
create policy "Read your own media and media of visible pins"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'pin-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.posts p
        where (p.video_path = name or p.cover_path = name)
          and p.status = 'approved'
          and not public.is_blocked(p.author_id)
      )
    )
  );
