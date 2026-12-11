import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MasonryFeed } from '@/components/MasonryFeed';
import { Banner, Body, Chip, Row } from '@/components/ui';
import { FEED_TABS } from '@/constants/interests';
import { useAuth } from '@/lib/auth';
import { PAGE_SIZE, fetchFeed, friendlyError, type Pin } from '@/lib/posts';
import { theme } from '@/theme';

type Tab = (typeof FEED_TABS)[number];

export default function HomeScreen() {
  const { profile, isKid, canParticipate } = useAuth();
  const [tab, setTab] = useState<Tab>(FEED_TABS[0]);
  const [pins, setPins] = useState<Pin[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasMore = useRef(true);
  const busy = useRef(false);
  const requestId = useRef(0);

  const load = useCallback(async (t: Tab, offset: number) => {
    // A fresh load (offset 0) always wins; "load more" waits for the current one.
    if (busy.current && offset > 0) return;
    const id = ++requestId.current;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const page = await fetchFeed(t.category, offset);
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

  // Reload when coming back to Home (e.g. after a pin got approved).
  useFocusEffect(
    useCallback(() => {
      load(tab, 0);
    }, [load, tab])
  );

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
        pins={pins}
        loading={loading && !refreshing}
        refreshing={refreshing}
        onRefresh={refresh}
        onEndReached={() => hasMore.current && !busy.current && load(tab, pins.length)}
        header={
          <View style={styles.header}>
            <Text style={styles.logo}>ASMR World</Text>
            <Text style={styles.hello}>Hi @{profile?.display_name} ( ˘ ³˘)♥</Text>
            {isKid && !canParticipate ? (
              <Banner tone="warn">Waiting for your grown-up to say yes. You can watch and explore meanwhile!</Banner>
            ) : null}
            <Row wrap>
              {FEED_TABS.map((t) => (
                <Chip key={t.label} label={t.label} selected={t.label === tab.label} onPress={() => switchTab(t)} />
              ))}
            </Row>
            {error ? <Banner tone="error">{error}</Banner> : null}
          </View>
        }
        empty={
          <View style={styles.empty}>
            <Text style={{ fontSize: 40 }}>🫧</Text>
            <Body center soft>
              No pins here yet. Be the first to share a recipe!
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
  logo: { fontFamily: theme.fonts.heading, fontSize: theme.fontSizes.hero, color: theme.colors.bubblegum },
  hello: { fontFamily: theme.fonts.body, fontSize: theme.fontSizes.body, color: theme.colors.plumSoft },
  empty: { alignItems: 'center', gap: theme.spacing.sm, padding: theme.spacing.xl },
});
