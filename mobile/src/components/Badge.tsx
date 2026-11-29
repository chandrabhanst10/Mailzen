import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { colors, radius } from '@/theme/tokens';

export type BadgeTone = 'success' | 'neutral' | 'danger' | 'primary' | 'warning';

const tones: Record<BadgeTone, { bg: string; text: string }> = {
  success: { bg: colors.successBg, text: colors.successText },
  neutral: { bg: colors.neutralBadgeBg, text: colors.neutralBadgeText },
  danger: { bg: colors.dangerBg, text: colors.dangerText },
  primary: { bg: colors.primaryTintBg, text: colors.primary },
  warning: { bg: colors.warningBg, text: colors.warningText },
};

export function Badge({ label, tone, icon }: { label: string; tone: BadgeTone; icon?: IconName }) {
  const t = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      {icon ? <Icon name={icon} size={12} color={t.text} /> : null}
      <AppText weight="semibold" size={12} lineHeight={16} color={t.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
});
