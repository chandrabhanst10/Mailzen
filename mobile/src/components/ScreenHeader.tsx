import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors } from '@/theme/tokens';

/** Back chevron + nav title (20/26 bold) + optional right action. */
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  const router = useRouter();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => router.back()}
        hitSlop={8}
        style={styles.back}
      >
        <Icon name="chevron-left" size={24} color={colors.text} />
      </Pressable>
      <AppText
        accessibilityRole="header"
        weight="bold"
        size={20}
        lineHeight={26}
        style={styles.title}
      >
        {title}
      </AppText>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 4,
    minHeight: 52,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
  right: { minWidth: 44, alignItems: 'flex-end', paddingRight: 8 },
});
