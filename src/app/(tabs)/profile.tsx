import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountCard } from '@/components/AccountCard';
import { PasscodeCard } from '@/components/PasscodeCard';
import { SaveAccountCard } from '@/components/SaveAccountCard';
import { MasonryFeed } from '@/components/MasonryFeed';
import { Banner, Body, Button, Card, Chip, Heading, Row } from '@/components/ui';
import { INTERESTS } from '@/constants/interests';
import { useAuth } from '@/lib/auth';
import { premiumReminder } from '@/lib/premium';
import { withMedia, type Pin } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';
import { theme } from '@/theme';

const CONSENT_TEXT: Record<Enums<'consent_status'>, string> = {
  not_needed: '',
  pending: '⏳ Waiting for your grown-up to say yes',
  approved: '✅ Your grown-up said yes',
  revoked: '✋ Your grown-up turned off posting',
};

export default function ProfileScreen() {
  const { userId, profile, settings, isKid, isGuest, isPremium, isModerator, interestSlugs, refresh, signOut } = useAuth();
  // Guests have no email, so signing out loses the account: ask first.
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [pins, setPins] = useState<Pin[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from('posts')
      .select('*')
      .eq('author_id', userId)
      .order('created_at', { ascending: false });
    setPins(await withMedia(data ?? []));
    setLoading(false);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
      refresh();
    }, [load, refresh])
  );

  const setStyle = async (style: Enums<'watching_style'>) => {
    if (!userId) return;
    await supabase.from('account_settings').update({ watching_style: style }).eq('id', userId);
    refresh();
  };

  const avatar = (profile?.avatar ?? {}) as { color?: string; sticker?: string };
  const reminder = premiumReminder(settings?.premium_expires_at ?? null);
  const pending = pins.filter((p) => p.status === 'pending').length;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <MasonryFeed
        pins={pins}
        loading={loading}
        showStatus
        autoplay={false}
        header={
          <View style={styles.header}>
            <View style={styles.top}>
              <View style={[styles.avatar, { backgroundColor: avatar.color ?? theme.colors.bubblegumSoft }]}>
                <Text style={{ fontSize: 40 }}>{avatar.sticker ?? '🫧'}</Text>
              </View>
              <Text style={styles.name}>@{profile?.display_name}</Text>
              <Text style={styles.meta}>
                {isKid ? 'Kid account' : 'Teen account'}
                {isPremium ? ' · 👑 Premium' : ''}
              </Text>
            </View>

            {settings && CONSENT_TEXT[settings.parent_consent] ? (
              <Banner tone={settings.parent_consent === 'approved' ? 'ok' : 'warn'}>
                {CONSENT_TEXT[settings.parent_consent]}
              </Banner>
            ) : null}
            {reminder ? <Banner tone="warn">{reminder}</Banner> : null}

            <Card>
              <Heading>👑 Premium</Heading>
              <Body soft>
                {isPremium
                  ? `Active until ${new Date(settings!.premium_expires_at!).toLocaleDateString()}.`
                  : 'Watch your boards offline. 1,000,000 VND once, for 3 years.'}
              </Body>
              <Button label={isPremium ? 'Manage Premium' : 'Learn more'} variant="secondary" onPress={() => router.push('/premium')} />
            </Card>

            <Card>
              <Heading>How I like to watch</Heading>
              <Row wrap>
                <Chip label="⚡ Quick videos" selected={settings?.watching_style === 'quick'} onPress={() => setStyle('quick')} />
                <Chip
                  label="📋 Step-by-step"
                  selected={settings?.watching_style === 'step_by_step'}
                  onPress={() => setStyle('step_by_step')}
                />
              </Row>
              <Heading>My interests</Heading>
              <Row wrap>
                {INTERESTS.filter((i) => interestSlugs.includes(i.slug)).map((i) => (
                  <Chip key={i.slug} label={i.label} selected color={theme.colors.mint} />
                ))}
              </Row>
            </Card>

            <PasscodeCard />
            <SaveAccountCard />
            <AccountCard />

            {isModerator ? <Button label="🛡️ Safety check queue" variant="secondary" onPress={() => router.push('/moderation')} /> : null}

            <Heading>My pins</Heading>
            {pending ? <Body soft>{pending} hidden while a helper checks a report.</Body> : null}
          </View>
        }
        empty={<Body soft>You haven&apos;t posted yet. Tap Create to share your first recipe!</Body>}
      />
      <View style={styles.footer}>
        {confirmSignOut ? (
          <>
            <Banner tone="warn">
              Your account is not saved yet. If you sign out now, your pins and boards are gone for good. Save it first
              (above).
            </Banner>
            <Button label="Sign out anyway" variant="danger" onPress={signOut} />
            <Button label="Stay signed in" variant="secondary" onPress={() => setConfirmSignOut(false)} />
          </>
        ) : (
          <Button label="Sign out" variant="ghost" onPress={() => (isGuest ? setConfirmSignOut(true) : signOut())} />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.cream },
  header: { gap: theme.spacing.md, marginBottom: theme.spacing.md },
  top: { alignItems: 'center', gap: theme.spacing.xs },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: theme.borders.width,
    borderColor: theme.borders.color,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: theme.fonts.heading, fontSize: theme.fontSizes.title, color: theme.colors.plum },
  meta: { fontFamily: theme.fonts.body, fontSize: theme.fontSizes.small, color: theme.colors.plumSoft },
  footer: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm },
});
