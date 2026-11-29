import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type DimensionValue } from 'react-native';
import { colors } from '@/theme/tokens';

export function SkeletonBlock({
  width = '100%',
  height = 14,
}: {
  width?: DimensionValue;
  height?: number;
}) {
  const [opacity] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[styles.block, { width, height, opacity }]} />;
}

/** Placeholder rows for loading lists. */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, i > 0 ? styles.divider : null]}>
          <SkeletonBlock width="55%" height={15} />
          <SkeletonBlock width="80%" height={12} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: colors.neutralBadgeBg, borderRadius: 6 },
  row: { padding: 16, gap: 8, backgroundColor: colors.surface },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
});
