import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

/**
 * Calls one of our Supabase Edge Functions (see supabase/functions).
 * Returns the JSON answer, or throws an Error with a friendly message
 * the function sent back.
 */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const answer = await error.context.json().catch(() => null);
      if (answer?.error) throw new Error(answer.error);
    }
    throw new Error('Could not reach ASMR World. Check the internet and try again.');
  }
  return data as T;
}
