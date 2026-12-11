import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MasonryFeed } from '@/components/MasonryFeed';
import { Banner, Body, Chip, Heading, Row, Title } from '@/components/ui';
import { INTERESTS } from '@/constants/interests';
import { friendlyError, searchPins, type Pin } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(params.q ?? '');
  const [searched, setSearched] = useState<string | null>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (q: string) => {
    const term = q.trim();
    if (!term) return;
    setQuery(term);
    setSearched(term);
    setLoading(true);
    setError(null);
    try {
      setPins(await searchPins(term));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.rpc('popular_tags', { p_limit: 12 }).then(({ data }) => setTags((data ?? []).map((t) => t.tag)));
  }, []);

  // Tapping a #tag on a pin opens Search with that tag.
  useEffect(() => {
    if (params.q) {
      const q = params.q;
      Promise.resolve().then(() => run(q));
    }
  }, [params.q, run]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <MasonryFeed
        pins={pins}
        loading={loading}
        header={
          <View style={styles.header}>
            <Title>Search</Title>
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => run(query)}
              placeholder="Try #glitter or butter slime"
              placeholderTextColor={theme.colors.plumSoft}
              returnKeyType="search"
              autoCapitalize="none"
              style={styles.input}
            />
            {tags.length ? (
              <>
                <Heading>Popular tags</Heading>
                <Row wrap>
                  {tags.map((t) => (
                    <Chip key={t} label={`#${t}`} color={theme.colors.sky} selected={searched === `#${t}`} onPress={() => run(`#${t}`)} />
                  ))}
                </Row>
              </>
            ) : null}
            <Heading>Browse</Heading>
            <Row wrap>
              {INTERESTS.map((i) => (
                <Chip key={i.slug} label={i.label} color={theme.colors.mint} selected={searched === i.label} onPress={() => run(i.label)} />
              ))}
            </Row>
            {error ? <Banner tone="error">{error}</Banner> : null}
          </View>
        }
        empty={searched ? <Body center soft>No pins found for “{searched}”.</Body> : null}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.cream },
  header: { gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  input: {
    backgroundColor: theme.colors.white,
    borderRadius: theme.radii.pill,
    borderWidth: theme.borders.width,
    borderColor: theme.borders.color,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm + 4,
    fontFamily: theme.fonts.body,
    fontSize: theme.fontSizes.body,
    color: theme.colors.plum,
  },
});
