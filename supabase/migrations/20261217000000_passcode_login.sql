-- =====================================================================
-- Sign in with profile name + secret passcode (no email needed)
--
-- How it works (see supabase/functions/passcode-login/index.ts):
--  * On the Me page someone picks a 6-digit secret passcode. The Edge
--    Function stores only a bcrypt hash of it here (never the passcode).
--  * On another phone they type their profile name + passcode. The Edge
--    Function checks the hash, counts wrong tries, and if it matches,
--    hands the app a one-time Supabase login token for that account.
--  * Supabase logins need an email behind the scenes. A guest account
--    that picks a passcode gets a hidden placeholder address
--    <user id>@passcode.tingles.invalid (".invalid" can never receive
--    mail). Accounts that already have a real email keep it.
--
-- What this file adds:
--  1. Profile names are unique ignoring upper/lower case.
--  2. passcode_logins: the bcrypt hash per account (server-only).
--  3. passcode_attempts + 3 server-only functions: wrong-try counting and
--     lockouts, per profile name and per network address.
--  4. is_guest() also counts passcode-only accounts, so guest daily
--     limits and the "guest reports don't auto-hide" rule stay the same.
--  5. request_parent_consent never uses the hidden placeholder address.
--     Parent consent rules are otherwise unchanged.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Profile names: unique ignoring case (GlitterPanda42 = glitterpanda42).
--    Existing clashes (if any) keep the oldest; newer ones get new digits.
-- ---------------------------------------------------------------------
do $$
declare
  r record;
  v_base text;
  v_new text;
begin
  for r in
    select id, display_name
      from (
        select id, display_name,
               row_number() over (partition by lower(display_name) order by created_at, id) as n
          from public.profiles
      ) x
     where n > 1
  loop
    v_base := left(regexp_replace(r.display_name, '[0-9]+$', ''), 19);
    if char_length(v_base) < 3 then v_base := 'Tingler'; end if;
    loop
      v_new := v_base || (10000 + floor(random() * 89999))::int::text;
      exit when not exists (select 1 from public.profiles p where lower(p.display_name) = lower(v_new));
    end loop;
    update public.profiles set display_name = v_new where id = r.id;
  end loop;
end;
$$;

create unique index if not exists profiles_display_name_lower_idx
  on public.profiles (lower(display_name));

-- ---------------------------------------------------------------------
-- 2. Passcode hashes. Server-only: the app never reads or writes this.
-- ---------------------------------------------------------------------
create table public.passcode_logins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  passcode_hash text not null,           -- bcrypt, made in the Edge Function
  updated_at timestamptz not null default now()
);

alter table public.passcode_logins enable row level security;
revoke all on public.passcode_logins from anon, authenticated;
grant select, insert, update, delete on public.passcode_logins to service_role;

-- ---------------------------------------------------------------------
-- 3. Wrong-try counting and lockouts. Server-only.
--    key = 'name:<profile name, lower case>' or 'ip:<keyed hash of address>'
--    Rows are kept for unknown names too, so the answers never reveal
--    whether a profile name exists.
--
--    Per profile name (24-hour window):
--       5 wrong tries → locked 15 minutes
--      10 wrong tries → locked 1 hour
--      15 wrong tries → locked until the 24 hours are over
--    Per network address (1-hour window):
--      30 wrong tries → locked for the rest of the hour
--    A 6-digit passcode has 1,000,000 choices, so at most ~15 guesses a
--    day per name makes guessing hopeless.
-- ---------------------------------------------------------------------
create table public.passcode_attempts (
  key text primary key,
  failures int not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz
);

alter table public.passcode_attempts enable row level security;
revoke all on public.passcode_attempts from anon, authenticated;
grant select, insert, update, delete on public.passcode_attempts to service_role;

-- Latest lock end for any of the keys, or null when none is locked.
create or replace function public.passcode_locked_until(p_keys text[])
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(a.locked_until)
    from public.passcode_attempts a
   where a.key = any (p_keys) and a.locked_until > now();
$$;

-- Counts one wrong try against the name and the address.
create or replace function public.passcode_record_failure(p_name_key text, p_ip_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fails int;
  v_start timestamptz;
begin
  -- Per profile name, 24-hour window.
  insert into public.passcode_attempts as a (key, failures, window_started_at)
  values (p_name_key, 1, now())
  on conflict (key) do update
    set failures = case when a.window_started_at < now() - interval '24 hours' then 1 else a.failures + 1 end,
        window_started_at = case when a.window_started_at < now() - interval '24 hours' then now() else a.window_started_at end
  returning failures, window_started_at into v_fails, v_start;

  update public.passcode_attempts
     set locked_until = case
           when v_fails >= 15 then v_start + interval '24 hours'
           when v_fails >= 10 then now() + interval '1 hour'
           when v_fails >= 5 then now() + interval '15 minutes'
           else locked_until
         end
   where key = p_name_key and v_fails >= 5 and (v_fails % 5 = 0 or v_fails > 15);

  -- Per network address, 1-hour window.
  if p_ip_key is not null then
    insert into public.passcode_attempts as a (key, failures, window_started_at)
    values (p_ip_key, 1, now())
    on conflict (key) do update
      set failures = case when a.window_started_at < now() - interval '1 hour' then 1 else a.failures + 1 end,
          window_started_at = case when a.window_started_at < now() - interval '1 hour' then now() else a.window_started_at end
    returning failures, window_started_at into v_fails, v_start;

    if v_fails >= 30 then
      update public.passcode_attempts set locked_until = v_start + interval '1 hour' where key = p_ip_key;
    end if;
  end if;
end;
$$;

-- Right passcode: forget the wrong tries for that name.
create or replace function public.passcode_clear_failures(p_name_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.passcode_attempts where key = p_name_key;
$$;

revoke execute on function public.passcode_locked_until(text[]) from public, anon, authenticated;
revoke execute on function public.passcode_record_failure(text, text) from public, anon, authenticated;
revoke execute on function public.passcode_clear_failures(text) from public, anon, authenticated;
grant execute on function public.passcode_locked_until(text[]) to service_role;
grant execute on function public.passcode_record_failure(text, text) to service_role;
grant execute on function public.passcode_clear_failures(text) to service_role;

-- ---------------------------------------------------------------------
-- 4. Passcode-only accounts still count as guests (no real email saved).
-- ---------------------------------------------------------------------
create or replace function public.is_guest()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
      or coalesce(((select auth.jwt()) ->> 'email') like '%@passcode.tingles.invalid', false);
$$;

grant execute on function public.is_guest() to authenticated;

-- ---------------------------------------------------------------------
-- 5. Parent consent: same as before, but never use the hidden
--    placeholder address as the grown-up's email.
-- ---------------------------------------------------------------------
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
    if v_email like '%@passcode.tingles.invalid' then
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

  select u.email into v_email from auth.users u
   where u.id = v_uid and u.email not like '%@passcode.tingles.invalid';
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
