import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { JoinPrompt, startJoining } from '@/components/JoinPrompt';
import { MasonryFeed } from '@/components/MasonryFeed';
import { Banner, Body, Button, Chip, Row } from '@/components/ui';
import { FEED_TABS } from '@/constants/interests';
import { useAuth } from '@/lib/auth';
import { PAGE_SIZE, fetchPublicFeed, friendlyError, type PublicPin } from '@/lib/posts';
import { theme } from '@/theme';

type Tab = (typeof FEED_TABS)[number];

/**
 * Watch-only mode: published pins for anyone, no account. Nothing about the
 * watcher is saved or sent (no interests, no history, no tracking), so the
 * feed is simply newest first.
 */
export default function WatchFeedScreen() {
  const { isOnboarded } = useAuth();
  const [tab, setTab] = useState<Tab>(FEED_TABS[0]);
  const [pins, setPins] = useState<PublicPin[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showJoin, setShowJoin] = useState(false);
  const hasMore = useRef(true);
  const busy = useRef(false);
  const requestId = useRef(0);

  const load = useCallback(async (t: Tab, offset: number) => {
    if (busy.current && offset > 0) return;
    const id = ++requestId.current;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const page = await fetchPublicFeed(t.category, offset);
      if (id !== requestId.current) return;
      hasMore.current = page.length === PAGE_SIZE;
      setPins((prev) => (offset === 0 ? page : [...prev, ...page.filter((p) => !prev.some((x) => x.id === p.id))]));
    } catch (e) {
      if (id === requestId.current) setError(friendlyError(e));
    } finally {
      if (id === requestId.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!isOnboarded) load(tab, 0);
    }, [load, tab, isOnboarded])
  );

  // Already a member: use the full app.
  if (isOnboarded) return <Redirect href="/" />;

  const switchTab = (t: Tab) => {
    if (t.label === tab.label) return;
    setPins([]);
    hasMore.current = true;
    setTab(t);
  };

  const refresh = async () => {
    setRefreshing(true);
    await load(tab, 0);
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <MasonryFeed
        watchOnly
        pins={pins}
        loading={loading && !refreshing}
        refreshing={refreshing}
        onRefresh={refresh}
        onEndReached={() => hasMore.current && !busy.current && load(tab, pins.length)}
        header={
          <View style={styles.header}>
            <View style={styles.topRow}>
              <Text style={styles.logo}>Tingles</Text>
              <Button label="Join" onPress={startJoining} style={styles.join} />
            </View>
            <Text style={styles.hello}>👀 Just watching. No account, nothing saved about you.</Text>
            <Row wrap>
              {FEED_TABS.map((t) => (
                <Chip
                  key={t.label}
                  label={t.category === null ? 'Newest' : t.label}
                  selected={t.label === tab.label}
                  onPress={() => switchTab(t)}
                />
              ))}
              <Chip label="➕ Post a recipe" onPress={() => setShowJoin(!showJoin)} />
            </Row>
            {showJoin ? <JoinPrompt onClose={() => setShowJoin(false)} /> : null}
            {error ? <Banner tone="error">{error}</Banner> : null}
          </View>
        }
        empty={
          <View style={styles.empty}>
            <Text style={{ fontSize: 40 }}>🫧</Text>
            <Body center soft>
              No pins here yet. Check back soon!
            </Body>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.cream },
  header: { gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  logo: { fontFamily: theme.fonts.heading, fontSize: theme.fontSizes.hero, color: theme.colors.bubblegum },
  join: { paddingHorizontal: theme.spacing.lg },
  hello: { fontFamily: theme.fonts.body, fontSize: theme.fontSizes.body, color: theme.colors.plumSoft },
  empty: { alignItems: 'center', gap: theme.spacing.sm, padding: theme.spacing.xl },
});
