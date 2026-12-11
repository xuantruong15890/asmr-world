-- =====================================================================
-- ASMR World: safety and launch (step 4)
--  * Reports: one report per person per thing, auto-hide after 3 reports,
--    moderators see and resolve reports
--  * Edited pins go back to the safety check
--  * Parent consent links (emailed by the parent-consent Edge Function)
--  * Premium purchases checked by the verify-purchase Edge Function
-- Run this AFTER 20261212000000_mvp_features.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------

-- Reports already filed twice by the same person are dropped, keeping the first.
delete from public.reports r
 using public.reports older
 where r.reporter_id = older.reporter_id
   and r.target_type = older.target_type
   and r.target_id = older.target_id
   and r.created_at > older.created_at;

create unique index reports_one_per_person_idx
  on public.reports (reporter_id, target_type, target_id);

create index reports_target_idx on public.reports (target_type, target_id, status);

-- Marks pins and comments that were hidden because of reports (not new ones
-- still waiting for their first check), so "keep" can put them back.
alter table public.posts add column hidden_by_reports boolean not null default false;
alter table public.comments add column hidden_by_reports boolean not null default false;

-- How many different people must report a pin or comment before it is
-- hidden automatically and sent back to the safety check queue.
create or replace function public.report_hide_threshold()
returns int
language sql
immutable
as $$ select 3 $$;

-- After each new report: if enough different people reported the same pin
-- or comment, hide it (status back to 'pending') until a moderator looks.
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
   where r.target_type = new.target_type
     and r.target_id = new.target_id
     and r.status = 'open';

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

create trigger reports_hide_after_reports
  after insert on public.reports
  for each row execute function public.hide_after_reports();

-- Once a pin or comment leaves the queue (approved, rejected, removed), it
-- is no longer "hidden by reports".
create or replace function public.clear_hidden_by_reports()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'pending' then
    new.hidden_by_reports := false;
  end if;
  return new;
end;
$$;

create trigger posts_clear_hidden
  before update of status on public.posts
  for each row execute function public.clear_hidden_by_reports();
create trigger comments_clear_hidden
  before update of status on public.comments
  for each row execute function public.clear_hidden_by_reports();

create policy "Moderators see all reports"
  on public.reports for select to authenticated
  using (public.is_moderator());

-- Moderator decision on a report. 'remove' takes the pin or comment down;
-- 'keep' dismisses the report and puts a hidden pin or comment back.
-- Every open report on the same thing is closed with the same decision.
create or replace function public.resolve_report(p_report_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.reports;
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do this';
  end if;
  if p_action not in ('remove', 'keep') then
    raise exception 'Action must be remove or keep';
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if not found then
    raise exception 'Report not found';
  end if;

  if p_action = 'remove' then
    if v_report.target_type = 'post' then
      update public.posts
         set status = 'removed', rejection_reason = 'Removed after a report',
             approved_at = null, hidden_by_reports = false
       where id = v_report.target_id;
    elsif v_report.target_type = 'comment' then
      update public.comments set status = 'removed', hidden_by_reports = false
       where id = v_report.target_id;
    end if;
  else
    -- Only put back things that reports had hidden after they were approved.
    if v_report.target_type = 'post' then
      update public.posts set status = 'approved', hidden_by_reports = false
       where id = v_report.target_id and hidden_by_reports;
    elsif v_report.target_type = 'comment' then
      update public.comments set status = 'approved', hidden_by_reports = false
       where id = v_report.target_id and hidden_by_reports;
    end if;
  end if;

  update public.reports
     set status = case when p_action = 'remove' then 'actioned'::public.report_status
                       else 'dismissed'::public.report_status end,
         resolved_at = now()
   where target_type = v_report.target_type
     and target_id = v_report.target_id
     and status = 'open';
end;
$$;

revoke execute on function public.resolve_report(uuid, text) from public, anon;
grant execute on function public.resolve_report(uuid, text) to authenticated;

-- Open reports grouped by the thing reported, for the moderation screen.
create or replace function public.open_reports()
returns table (
  report_id uuid,
  target_type public.report_target,
  target_id uuid,
  report_count bigint,
  reasons text[],
  details text[],
  first_reported_at timestamptz,
  preview text,
  author_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do this';
  end if;
  return query
    select (array_agg(r.id order by r.created_at))[1],
           r.target_type,
           r.target_id,
           count(*),
           array_agg(distinct r.reason::text),
           array_remove(array_agg(r.details), null),
           min(r.created_at),
           coalesce(p.title, c.body, pr.display_name),
           coalesce(pa.display_name, ca.display_name, pr.display_name)
      from public.reports r
      left join public.posts p on r.target_type = 'post' and p.id = r.target_id
      left join public.profiles pa on pa.id = p.author_id
      left join public.comments c on r.target_type = 'comment' and c.id = r.target_id
      left join public.profiles ca on ca.id = c.author_id
      left join public.profiles pr on r.target_type = 'profile' and pr.id = r.target_id
     where r.status = 'open'
     group by r.target_type, r.target_id, p.title, c.body, pr.display_name, pa.display_name, ca.display_name
     order by count(*) desc, min(r.created_at);
end;
$$;

revoke execute on function public.open_reports() from public, anon;
grant execute on function public.open_reports() to authenticated;

-- ---------------------------------------------------------------------
-- Edited pins go back to the safety check, so an approved pin cannot be
-- swapped for a different video or text afterwards.
-- ---------------------------------------------------------------------
create or replace function public.recheck_edited_post()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_moderator() then
    return new;
  end if;
  if new.status = 'approved' and (
       new.title is distinct from old.title
    or new.description is distinct from old.description
    or new.video_path is distinct from old.video_path
    or new.cover_path is distinct from old.cover_path
    or new.tags is distinct from old.tags
  ) then
    new.status := 'pending';
    new.approved_at := null;
  end if;
  return new;
end;
$$;

create trigger posts_recheck_edited
  before update on public.posts
  for each row execute function public.recheck_edited_post();

-- ---------------------------------------------------------------------
-- Parent consent links. Server only: the parent-consent Edge Function
-- (service role) creates a random link for the grown-up's email and
-- stores only its SHA-256 hash here.
-- ---------------------------------------------------------------------
create table public.parent_consent_links (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  decided_at timestamptz,
  decision public.consent_status
);

create index parent_consent_links_child_idx on public.parent_consent_links (child_id, created_at desc);

alter table public.parent_consent_links enable row level security;
revoke all on public.parent_consent_links from authenticated, anon;

-- Server-side: record a grown-up's answer. Called by the Edge Function with
-- the service role only.
create or replace function public.record_parent_decision(p_child_id uuid, p_approve boolean, p_method text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.account_settings
     set parent_consent = case when p_approve then 'approved'::public.consent_status
                               else 'revoked'::public.consent_status end
   where id = p_child_id and account_type = 'kid';

  update public.parental_consents
     set verified_at = case when p_approve then now() else null end,
         provider = p_method
   where child_id = p_child_id;
end;
$$;

revoke execute on function public.record_parent_decision(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.record_parent_decision(uuid, boolean, text) to service_role;

-- ---------------------------------------------------------------------
-- Premium purchases. Server only: verify-purchase checks each purchase
-- with Apple or Google, then calls grant_premium.
-- ---------------------------------------------------------------------
create table public.premium_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  product_id text not null,
  -- Apple transactionId or Google orderId (falls back to the purchase token).
  store_transaction_id text not null,
  purchased_at timestamptz not null,
  premium_until timestamptz not null,
  created_at timestamptz not null default now(),
  unique (platform, store_transaction_id)
);

create index premium_purchases_user_idx on public.premium_purchases (user_id);

alter table public.premium_purchases enable row level security;
revoke all on public.premium_purchases from authenticated, anon;

-- Adds 3 years of Premium. Buying again early adds the 3 years on top of
-- the time left. The same store transaction is only ever counted once.
create or replace function public.grant_premium(
  p_user_id uuid,
  p_platform text,
  p_product_id text,
  p_transaction_id text,
  p_purchased_at timestamptz
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.premium_purchases;
  v_current timestamptz;
  v_until timestamptz;
begin
  select * into v_existing
    from public.premium_purchases
   where platform = p_platform and store_transaction_id = p_transaction_id;
  if found then
    if v_existing.user_id <> p_user_id then
      raise exception 'This purchase belongs to another account';
    end if;
    return v_existing.premium_until;
  end if;

  select premium_expires_at into v_current
    from public.account_settings where id = p_user_id
     for update;
  if not found then
    raise exception 'No account for this user';
  end if;

  v_until := greatest(p_purchased_at, coalesce(v_current, p_purchased_at)) + interval '3 years';

  insert into public.premium_purchases
    (user_id, platform, product_id, store_transaction_id, purchased_at, premium_until)
  values (p_user_id, p_platform, p_product_id, p_transaction_id, p_purchased_at, v_until);

  update public.account_settings set premium_expires_at = v_until where id = p_user_id;
  return v_until;
end;
$$;

revoke execute on function public.grant_premium(uuid, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.grant_premium(uuid, text, text, text, timestamptz) to service_role;
