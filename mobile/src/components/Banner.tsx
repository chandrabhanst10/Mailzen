import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { colors, radius } from '@/theme/tokens';

type Tone = 'warning' | 'danger' | 'info' | 'dark';

const tones: Record<
  Tone,
  { bg: string; border: string; title: string; text: string; icon: IconName }
> = {
  warning: {
    bg: colors.warningBg,
    border: colors.warningBorder,
    title: colors.warningTitle,
    text: colors.warningText,
    icon: 'warning',
  },
  danger: {
    bg: colors.dangerBg,
    border: colors.dangerBorder,
    title: colors.dangerText,
    text: colors.dangerText,
    icon: 'warning',
  },
  info: {
    bg: colors.primaryTintBg,
    border: colors.primaryTintBorder,
    title: colors.primary,
    text: colors.textSecondary,
    icon: 'info',
  },
  dark: {
    bg: colors.text,
    border: colors.text,
    title: colors.white,
    text: colors.white,
    icon: 'info',
  },
};

interface BannerProps {
  tone: Tone;
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: IconName;
}

export function Banner({ tone, title, message, actionLabel, onAction, icon }: BannerProps) {
  const t = tones[tone];
  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: t.bg, borderColor: t.border }]}
    >
      <Icon name={icon ?? t.icon} size={18} color={t.title} />
      <View style={styles.texts}>
        {title ? (
          <AppText weight="semibold" size={14} color={t.title}>
            {title}
          </AppText>
        ) : null}
        {message ? (
          <AppText size={13} color={t.text}>
            {message}
          </AppText>
        ) : null}
        {actionLabel && onAction ? (
          <Pressable accessibilityRole="link" onPress={onAction} hitSlop={10} style={styles.action}>
            <AppText weight="semibold" size={13} color={t.title} style={styles.underline}>
              {actionLabel}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderRadius: radius.input,
  },
  texts: { flex: 1, gap: 2 },
  action: { marginTop: 4, alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
