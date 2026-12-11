// Deletes the signed-in user's account and everything they posted.
// Apple requires account deletion inside the app; Google requires it too.
//
// Deploy: npx supabase functions deploy delete-account --no-verify-jwt
// (the function checks the login itself, which also works with the new
// publishable keys).

import { corsHeaders, fail, json } from '../_shared/http.ts';
import { adminClient, callerId, deleteUserCompletely } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Use POST', 405);

  try {
    const admin = adminClient();
    const userId = await callerId(req, admin);
    if (!userId) return fail('Please sign in again.', 401);

    await deleteUserCompletely(admin, userId);
    return json({ deleted: true });
  } catch (e) {
    console.error('delete-account failed', e);
    return fail('Something went wrong. Please try again, or email us and we will delete it for you.', 500);
  }
});
