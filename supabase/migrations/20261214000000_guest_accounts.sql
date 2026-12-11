-- =====================================================================
-- Guest accounts: start without an email
--
-- People now join with Supabase "anonymous sign-in" (a guest account),
-- so no email or password is asked at sign-up. They can save the account
-- later with an email + password from the Me page.
--
-- Needs: Supabase dashboard → Authentication → Sign In / Providers →
-- "Allow anonymous sign-ins" turned ON.
--
-- What still works the same for guests:
--  * The sign-up trigger (handle_new_user) reads birth_year from the user
--    metadata the app sends with the guest sign-in, so kid/teen is set the
--    same way and under 10 is still refused.
--  * Guests use the normal "authenticated" role, so every row level
--    security rule (own rows only, kids wait for a parent, pre-moderation,
--    blocks) applies to them unchanged.
--
-- What this file adds:
--  1. Kids 10-12 still give a grown-up's email (only the grown-up's email,
--     never the child's). It is passed to request_parent_consent and kept
--     server-only in parental_consents.
--  2. Simple daily limits for guest accounts (spam protection).
--  3. Reports from guest accounts still reach moderators, but do not count
--     towards hiding a pin automatically (so throwaway accounts cannot
--     gang up to hide someone's pin).
-- =====================================================================

-- True when the signed-in user is a guest (has not saved an email yet).
create or replace function public.is_guest()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false);
$$;

grant execute on function public.is_guest() to authenticated;

-- ---------------------------------------------------------------------
-- 1. Parent consent request: the grown-up's email can now be given
--    directly (guest kids have no email on their account).
--    Called with no email it keeps the saved one, or uses the account
--    email (kids who joined with the old email sign-up).
-- ---------------------------------------------------------------------
drop function if exists public.request_parent_consent();

create or replace function public.request_parent_consent(p_parent_email text default null)
returns public.consent_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := nullif(lower(trim(p_parent_email)), '');
  v_status public.consent_status;
begin
  select s.parent_consent into v_status
    from public.account_settings s
   where s.id = v_uid and s.account_type = 'kid';

  if v_status is null then
    return 'not_needed';
  end if;

  if v_email is not null then
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
      raise exception 'That email does not look right. Please check it.';
    end if;
    -- Once a grown-up has said yes, the child cannot swap in another email.
    if v_status = 'approved' then
      return v_status;
    end if;
    insert into public.parental_consents (child_id, parent_email)
    values (v_uid, v_email)
    on conflict (child_id) do update set parent_email = excluded.parent_email;
    return v_status;
  end if;

  if exists (select 1 from public.parental_consents c where c.child_id = v_uid) then
    return v_status;
  end if;

  select u.email into v_email from auth.users u where u.id = v_uid;
  if v_email is null then
    raise exception 'No grown-up email saved yet.';
  end if;

  insert into public.parental_consents (child_id, parent_email)
  values (v_uid, v_email);

  return v_status;
end;
$$;

revoke execute on function public.request_parent_consent(text) from public, anon;
grant execute on function public.request_parent_consent(text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Daily limits for guest accounts. Saved accounts are not limited here.
--    Pins: 3 a day. Comments: 20 a day. Reports: 10 a day. Boards: 10 a day.
--    (All pins and kid comments are still checked by moderators first.)
-- ---------------------------------------------------------------------
create or replace function public.guest_daily_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int := TG_ARGV[0]::int;
  v_owner_column text := TG_ARGV[1];
  v_count int;
begin
  if not public.is_guest() then
    return new;
  end if;

  execute format(
    'select count(*) from %I.%I where %I = $1 and created_at > now() - interval ''1 day''',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, v_owner_column
  ) into v_count using (select auth.uid());

  if v_count >= v_limit then
    raise exception 'Daily limit reached. Save your account (Me → Save my account) to do more.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger posts_guest_limit
  before insert on public.posts
  for each row execute function public.guest_daily_limit('3', 'author_id');
create trigger comments_guest_limit
  before insert on public.comments
  for each row execute function public.guest_daily_limit('20', 'author_id');
create trigger reports_guest_limit
  before insert on public.reports
  for each row execute function public.guest_daily_limit('10', 'reporter_id');
create trigger boards_guest_limit
  before insert on public.boards
  for each row execute function public.guest_daily_limit('10', 'owner_id');

-- ---------------------------------------------------------------------
-- 3. Auto-hide after reports: only count reports from saved accounts.
--    Guest reports still show in the moderators' queue.
-- ---------------------------------------------------------------------
create or replace function public.hide_after_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_open int;
begin
  select count(*) into v_open
    from public.reports r
    join auth.users u on u.id = r.reporter_id
   where r.target_type = new.target_type
     and r.target_id = new.target_id
     and r.status = 'open'
     and not coalesce(u.is_anonymous, false);

  if v_open >= public.report_hide_threshold() then
    if new.target_type = 'post' then
      update public.posts set status = 'pending', hidden_by_reports = true
       where id = new.target_id and status = 'approved';
    elsif new.target_type = 'comment' then
      update public.comments set status = 'pending', hidden_by_reports = true
       where id = new.target_id and status = 'approved';
    end if;
  end if;
  return new;
end;
$$;
