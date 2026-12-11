import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { requireEnv } from './http.ts';

/** Server client with full access. Never send its key to the app. */
export function adminClient(): SupabaseClient {
  return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The signed-in user who called the function, or null. */
export async function callerId(req: Request, admin: SupabaseClient): Promise<string | null> {
  const header = req.headers.get('Authorization') ?? '';
  const token = header.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}

const MEDIA_BUCKET = 'pin-media';

/**
 * Deletes a user for good: their uploaded videos and pictures, then the
 * login. The database removes everything else (profile, pins, comments,
 * boards, reactions, reports they filed) through "on delete cascade".
 */
export async function deleteUserCompletely(admin: SupabaseClient, userId: string): Promise<void> {
  const bucket = admin.storage.from(MEDIA_BUCKET);
  for (;;) {
    const { data: files, error } = await bucket.list(userId, { limit: 1000 });
    if (error) throw error;
    if (!files || files.length === 0) break;
    const { error: removeError } = await bucket.remove(files.map((f) => `${userId}/${f.name}`));
    if (removeError) throw removeError;
    if (files.length < 1000) break;
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
}
