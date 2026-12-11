import { supabase } from '@/lib/supabase';
import type { Database, Enums, Tables } from '@/types/database';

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
 * media the user is allowed to see (watchers: published pins only).
 */
async function signMedia(paths: (string | null)[]): Promise<Map<string, string>> {
  const unique = Array.from(new Set(paths.filter((x): x is string => !!x)));
  const urlByPath = new Map<string, string>();
  if (unique.length === 0) return urlByPath;
  const { data } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(unique, 60 * 60);
  for (const s of data ?? []) {
    if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
  }
  return urlByPath;
}

export async function withMedia(posts: Tables<'posts'>[]): Promise<Pin[]> {
  if (posts.length === 0) return [];

  const authorIds = Array.from(new Set(posts.map((p) => p.author_id)));
  const [urlByPath, authors] = await Promise.all([
    signMedia(posts.flatMap((p) => [p.video_path, p.cover_path])),
    supabase.from('profiles').select('id, display_name').in('id', authorIds),
  ]);
  const nameById = new Map((authors.data ?? []).map((a) => [a.id, a.display_name]));

  return posts.map((p) => ({
    ...p,
    authorName: nameById.get(p.author_id) ?? null,
    videoUrl: p.video_path ? (urlByPath.get(p.video_path) ?? null) : null,
    coverUrl: p.cover_path ? (urlByPath.get(p.cover_path) ?? null) : null,
  }));
}

// ---------------------------------------------------------------------
// Watch-only mode (no account). These use public database functions that
// return published pins only, with no user ids. Nothing about the watcher
// is sent or stored.
// ---------------------------------------------------------------------

type PublicRow = Database['public']['Functions']['public_feed']['Returns'][number];

/** A published pin as watchers see it: no author id, no moderation fields. */
export type PublicPin = Omit<PublicRow, 'author_name'> & {
  authorName: string | null;
  videoUrl: string | null;
  coverUrl: string | null;
};

export type PublicPinDetail = {
  pin: PublicPin;
  ingredients: { position: number; name: string; amount: string | null }[];
  steps: { position: number; body: string }[];
  reactions: Record<Enums<'reaction_kind'>, number>;
};

async function withPublicMedia(rows: PublicRow[]): Promise<PublicPin[]> {
  const urlByPath = await signMedia(rows.flatMap((p) => [p.video_path, p.cover_path]));
  return rows.map(({ author_name, ...p }) => ({
    ...p,
    authorName: author_name,
    videoUrl: p.video_path ? (urlByPath.get(p.video_path) ?? null) : null,
    coverUrl: p.cover_path ? (urlByPath.get(p.cover_path) ?? null) : null,
  }));
}

export async function fetchPublicFeed(category: Enums<'pin_category'> | null, offset: number) {
  const { data, error } = await supabase.rpc('public_feed', {
    p_category: category,
    p_limit: PAGE_SIZE,
    p_offset: offset,
  });
  if (error) throw error;
  return withPublicMedia(data ?? []);
}

/** Null when the pin is not published (or does not exist). */
export async function fetchPublicPin(id: string): Promise<PublicPinDetail | null> {
  const { data, error } = await supabase.rpc('public_pin', { p_post_id: id });
  if (error) throw error;
  if (!data) return null;
  const detail = data as unknown as Omit<PublicPinDetail, 'pin'> & { pin: PublicRow };
  const [pin] = await withPublicMedia([detail.pin]);
  return { ...detail, pin };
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
