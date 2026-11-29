import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors } from '@/theme/tokens';

interface ListRowProps {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  value?: string;
  chevron?: boolean;
  onPress?: () => void;
  divider?: boolean;
  titleColor?: string;
  accessibilityLabel?: string;
}

export function ListRow({
  title,
  subtitle,
  left,
  right,
  value,
  chevron = false,
  onPress,
  divider = false,
  titleColor = colors.text,
  accessibilityLabel,
}: ListRowProps) {
  const content = (
    <>
      {left}
      <View style={styles.middle}>
        <AppText weight="medium" size={15} color={titleColor}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText size={13} color={colors.textSecondary}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText size={15} color={colors.textMuted}>
          {value}
        </AppText>
      ) : null}
      {right}
      {chevron ? <Icon name="chevron-right" size={18} color={colors.chevron} /> : null}
    </>
  );
  const style = [styles.row, divider ? styles.divider : null];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (value ? `${title}, ${value}` : title)}
      onPress={onPress}
      style={({ pressed }) => [style, pressed ? styles.pressed : null]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 52,
    backgroundColor: colors.surface,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  middle: { flex: 1, gap: 2 },
  pressed: { backgroundColor: colors.bg },
});
