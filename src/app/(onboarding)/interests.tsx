import { useState } from 'react';

import { Banner, Body, Button, Chip, Heading, Row, Screen, Title } from '@/components/ui';
import { INTERESTS, MIN_INTERESTS } from '@/constants/interests';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';
import { theme } from '@/theme';

/** Interests rank the For You feed. Saving 3+ finishes sign-up and opens the app. */
export default function InterestsScreen() {
  const { userId, interestSlugs, settings, refresh } = useAuth();
  const [picked, setPicked] = useState<string[]>(interestSlugs);
  const [style, setStyle] = useState<Enums<'watching_style'>>(settings?.watching_style ?? 'step_by_step');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (slug: string) =>
    setPicked((p) => (p.includes(slug) ? p.filter((s) => s !== slug) : [...p, slug]));

  const save = async () => {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      const del = await supabase.from('profile_interests').delete().eq('profile_id', userId);
      if (del.error) throw del.error;
      const ins = await supabase
        .from('profile_interests')
        .insert(picked.map((interest_slug) => ({ profile_id: userId, interest_slug })));
      if (ins.error) throw ins.error;
      await supabase.from('account_settings').update({ watching_style: style }).eq('id', userId);
      await refresh(); // the app opens automatically now
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title>Pick {MIN_INTERESTS} or more</Title>
      <Body soft>We&apos;ll fill your feed with what you love.</Body>
      <Row wrap>
        {INTERESTS.map((i) => (
          <Chip
            key={i.slug}
            label={i.label}
            selected={picked.includes(i.slug)}
            onPress={() => toggle(i.slug)}
            color={theme.colors.mint}
          />
        ))}
      </Row>
      <Heading>How do you like to watch?</Heading>
      <Row wrap>
        <Chip label="⚡ Quick videos" selected={style === 'quick'} onPress={() => setStyle('quick')} />
        <Chip label="📋 Step-by-step" selected={style === 'step_by_step'} onPress={() => setStyle('step_by_step')} />
      </Row>
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button
        label={picked.length < MIN_INTERESTS ? `Pick ${MIN_INTERESTS - picked.length} more` : "Let's go! ✨"}
        onPress={save}
        disabled={picked.length < MIN_INTERESTS}
        loading={busy}
      />
    </Screen>
  );
}
