import { supabase } from '@/lib/supabase';
import type { Enums, Tables } from '@/types/database';

export const MEDIA_BUCKET = 'pin-media';

/** A pin ready to show: the post row, its author's name and short-lived media links. */
export type Pin = Tables<'posts'> & {
  authorName: string | null;
  videoUrl: string | null;
  coverUrl: string | null;
};

/**
 * Videos and covers live in a private bucket, so the app asks Supabase for
 * signed links that work for one hour. The database only returns links for
 * media the user is allowed to see.
 */
export async function withMedia(posts: Tables<'posts'>[]): Promise<Pin[]> {
  if (posts.length === 0) return [];

  const paths = Array.from(
    new Set(posts.flatMap((p) => [p.video_path, p.cover_path]).filter((x): x is string => !!x))
  );
  const authorIds = Array.from(new Set(posts.map((p) => p.author_id)));

  const [signed, authors] = await Promise.all([
    paths.length
      ? supabase.storage.from(MEDIA_BUCKET).createSignedUrls(paths, 60 * 60)
      : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
    supabase.from('profiles').select('id, display_name').in('id', authorIds),
  ]);

  const urlByPath = new Map<string, string>();
  for (const s of signed.data ?? []) {
    if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
  }
  const nameById = new Map((authors.data ?? []).map((a) => [a.id, a.display_name]));

  return posts.map((p) => ({
    ...p,
    authorName: nameById.get(p.author_id) ?? null,
    videoUrl: p.video_path ? (urlByPath.get(p.video_path) ?? null) : null,
    coverUrl: p.cover_path ? (urlByPath.get(p.cover_path) ?? null) : null,
  }));
}

export const PAGE_SIZE = 20;

export async function fetchFeed(category: Enums<'pin_category'> | null, offset: number) {
  const { data, error } = await supabase.rpc('feed_for_you', {
    p_category: category,
    p_limit: PAGE_SIZE,
    p_offset: offset,
  });
  if (error) throw error;
  return withMedia(data ?? []);
}

export async function searchPins(query: string) {
  const { data, error } = await supabase.rpc('search_posts', { p_query: query, p_limit: 40 });
  if (error) throw error;
  return withMedia(data ?? []);
}

/** Turns "Glitter, #clear slime" into ["glitter", "clear slime"]. */
export function parseTags(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(/[,\n]/)
        .map((t) => t.replace(/#/g, '').trim().toLowerCase())
        .filter((t) => t.length > 0 && t.length <= 30)
    )
  ).slice(0, 10);
}

/** Friendly message for any error, so kids never see raw database text. */
export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : '';
  if (/network|fetch/i.test(msg)) return 'Oops, no internet. Try again in a moment.';
  if (/row-level security|permission/i.test(msg)) return 'You are not allowed to do that yet.';
  if (/duplicate key.*display_name|profiles_display_name_(key|lower_idx)/i.test(msg)) return 'That name is taken. Try another one!';
  if (/ages 10 and up/i.test(msg)) return 'Tingles is for ages 10 and up.';
  if (/Invalid login credentials/i.test(msg)) return 'Email or password is not right.';
  if (/already registered/i.test(msg)) return 'This email already has an account. Try signing in.';
  if (/Anonymous sign-ins are disabled/i.test(msg))
    return 'Starting without an email is switched off right now. Please try again later.';
  if (/rate limit|too many requests/i.test(msg)) return 'Lots of people are joining right now. Please try again in a few minutes.';
  if (/already been registered|email_exists/i.test(msg)) return 'This email already has an account. Sign out and sign in with it instead.';
  if (/Email not confirmed/i.test(msg)) return 'Please open the email we sent and tap the link first.';
  return msg || 'Something went wrong. Please try again.';
}
