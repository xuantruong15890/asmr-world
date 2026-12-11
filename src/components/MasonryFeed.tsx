import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { PinCard, pinAspect, type CardPin } from '@/components/PinCard';
import { Loading } from '@/components/ui';
import { theme } from '@/theme';

type Props = {
  pins: CardPin[];
  header?: ReactNode;
  empty?: ReactNode;
  loading?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  /** Show "Safety check" badges (on your own pins). */
  showStatus?: boolean;
  /** Play videos that are on screen. */
  autoplay?: boolean;
  /** Watch-only mode (no account): cards open the public pin page. */
  watchOnly?: boolean;
};

/**
 * Pinterest-style grid: 2 columns on phones, more on wide screens (web). Each pin goes into whichever column is
 * shorter, so cards of different heights pack neatly. Videos of the cards that
 * are on screen play muted, so videos live right inside the feed.
 */
export function MasonryFeed({
  pins,
  header,
  empty,
  loading,
  refreshing = false,
  onRefresh,
  onEndReached,
  showStatus,
  autoplay = true,
  watchOnly = false,
}: Props) {
  const [view, setView] = useState({ y: 0, h: 800 });
  const [columnsTop, setColumnsTop] = useState(0);
  const [layouts, setLayouts] = useState<Record<string, { y: number; h: number }>>({});

  const { width } = useWindowDimensions();
  // About 240px per column, so cards stay phone-sized on a big desktop screen.
  const columnCount = Math.max(2, Math.min(5, Math.floor(width / 240)));

  const columns = useMemo(() => {
    const cols: CardPin[][] = Array.from({ length: columnCount }, () => []);
    const heights: number[] = Array(columnCount).fill(0);
    for (const pin of pins) {
      const i = heights.indexOf(Math.min(...heights));
      cols[i].push(pin);
      heights[i] += 1 / pinAspect(pin) + 0.35; // card media height + info text
    }
    return cols;
  }, [pins, columnCount]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      setView({ y: contentOffset.y, h: layoutMeasurement.height });
      if (onEndReached && contentOffset.y + layoutMeasurement.height > contentSize.height - 600) {
        onEndReached();
      }
    },
    [onEndReached]
  );

  const isActive = (id: string) => {
    if (!autoplay) return false;
    const l = layouts[id];
    if (!l) return false;
    const top = columnsTop + l.y;
    const bottom = top + l.h;
    // At least half of the card is on screen.
    return bottom - l.h / 2 > view.y && top + l.h / 2 < view.y + view.h;
  };

  const onCardLayout = (id: string) => (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    setLayouts((prev) => (prev[id]?.y === y && prev[id]?.h === height ? prev : { ...prev, [id]: { y, h: height } }));
  };

  return (
    <ScrollView
      onScroll={onScroll}
      scrollEventThrottle={200}
      onLayout={(e) => setView((v) => ({ ...v, h: e.nativeEvent.layout.height }))}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.bubblegum} />
        ) : undefined
      }
      contentContainerStyle={styles.content}>
      {header}
      {pins.length === 0 && !loading ? empty : null}
      <View style={styles.columns} onLayout={(e) => setColumnsTop(e.nativeEvent.layout.y)}>
        {columns.map((col, ci) => (
          <View key={ci} style={styles.column}>
            {col.map((pin) => (
              <View key={pin.id} onLayout={onCardLayout(pin.id)}>
                <PinCard pin={pin} active={isActive(pin.id)} showStatus={showStatus} watchOnly={watchOnly} />
              </View>
            ))}
          </View>
        ))}
      </View>
      {loading ? <Loading /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: theme.spacing.md, paddingBottom: theme.spacing.xxl },
  columns: { flexDirection: 'row', gap: theme.spacing.md },
  column: { flex: 1 },
});
