import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';

export const REPORT_REASONS: { value: Enums<'report_reason'>; label: string }[] = [
  { value: 'unsafe', label: 'Unsafe' },
  { value: 'mean_or_bullying', label: 'Mean or bullying' },
  { value: 'personal_info', label: 'Shows personal info' },
  { value: 'spam', label: 'Spam' },
  { value: 'not_slime_or_asmr', label: 'Not slime / ASMR' },
  { value: 'other', label: 'Something else' },
];

export const REPORT_THANKS = 'Thanks for telling us. A helper will look at it. 💕';

/**
 * Files a report. Reporting the same thing twice is fine: it just says
 * thanks again (the database keeps one report per person per thing).
 */
export async function fileReport(
  reporterId: string,
  targetType: Enums<'report_target'>,
  targetId: string,
  reason: Enums<'report_reason'>
): Promise<{ error: unknown }> {
  const { error } = await supabase
    .from('reports')
    .insert({ reporter_id: reporterId, target_type: targetType, target_id: targetId, reason });
  if (error && error.code === '23505') return { error: null };
  return { error };
}
