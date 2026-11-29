import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { slowRequestStore } from '@/api/client';
import { useIsOffline } from '@/lib/netinfo';
import { useStore } from '@/lib/store';
import { colors } from '@/theme/tokens';

/** Non-blocking banners at the top: offline, and Render cold start. */
export function GlobalBanners() {
  const offline = useIsOffline();
  const slow = useStore(slowRequestStore);
  const insets = useSafeAreaInsets();
  if (!offline && !slow) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 4 }]}>
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.pill, offline ? styles.offline : styles.slow]}
      >
        <Icon name={offline ? 'wifi-off' : 'info'} size={16} color={colors.white} />
        <AppText weight="semibold" size={13} color={colors.white}>
          {offline ? "You're offline" : 'Server is waking up…'}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 10 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  offline: { backgroundColor: colors.dangerText },
  slow: { backgroundColor: colors.text },
});
