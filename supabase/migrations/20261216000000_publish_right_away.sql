-- =====================================================================
-- Publish right away (no safety check before a pin or comment appears)
--
-- Decided by the app owner on 2026-12-11: new pins and comments from
-- everyone (teens 13+ AND kids 10-12, guests included) show up for others
-- straight away. Safety now works AFTER posting:
--  * Anyone can report a pin or comment. 3 reports from saved accounts
--    hide it automatically and send it to the moderators' queue.
--  * Moderators still see open reports and can remove or put back.
--
-- What does NOT change:
--  * Kids 10-12 still cannot post, comment or save until a grown-up says yes.
--  * Kids can still only send the preset comment phrases (no free text).
--  * Kid boards stay private. Guest daily limits, blocking and account
--    deletion stay the same.
--  * The moderation queue and moderate_post / moderate_comment stay.
--
-- Run this AFTER 20261215000000_table_grants.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Every new pin and comment is approved as it is created.
--    The server sets this itself, whatever status the app sends, so a
--    pin can never be created as "rejected" or "removed" by the app.
-- ---------------------------------------------------------------------
create or replace function public.publish_on_create()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.status := 'approved';
  new.hidden_by_reports := false;
  if TG_TABLE_NAME = 'posts' then
    new.approved_at := now();
    new.rejection_reason := null;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_publish_on_create on public.posts;
create trigger posts_publish_on_create
  before insert on public.posts
  for each row execute function public.publish_on_create();

drop trigger if exists comments_publish_on_create on public.comments;
create trigger comments_publish_on_create
  before insert on public.comments
  for each row execute function public.publish_on_create();

-- ---------------------------------------------------------------------
-- 2. Insert rules: same people allowed as before, but the new row is now
--    "approved" (the row check runs after the trigger above).
-- ---------------------------------------------------------------------
drop policy if exists "Allowed users create pending posts" on public.posts;
drop policy if exists "Allowed users create posts" on public.posts;
create policy "Allowed users create posts"
  on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and status = 'approved'
    and public.can_participate()
  );

drop policy if exists "Allowed users write pending comments" on public.comments;
drop policy if exists "Allowed users write comments" on public.comments;
create policy "Allowed users write comments"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and status = 'approved'
    and public.can_participate()
    and public.can_view_post(post_id)
    and (
      -- Kids: a preset phrase only, word for word.
      (
        preset_key is not null
        and exists (
          select 1 from public.comment_presets cp
          where cp.key = preset_key and cp.body = comments.body
        )
      )
      -- Teens: free text or a preset.
      or (preset_key is null and not public.is_kid())
    )
  );

-- ---------------------------------------------------------------------
-- 3. Edits stay visible. Before, editing an approved pin sent it back to
--    the safety check. A pin hidden by reports stays hidden after an edit.
-- ---------------------------------------------------------------------
drop trigger if exists posts_recheck_edited on public.posts;

-- ---------------------------------------------------------------------
-- 4. Pins and comments already waiting in the queue go live now, except
--    ones that were hidden because of reports (moderators still decide
--    on those).
-- ---------------------------------------------------------------------
update public.posts
   set status = 'approved', approved_at = coalesce(approved_at, now())
 where status = 'pending' and not hidden_by_reports;

update public.comments
   set status = 'approved'
 where status = 'pending' and not hidden_by_reports;
