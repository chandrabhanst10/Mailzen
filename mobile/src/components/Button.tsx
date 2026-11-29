import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { colors, controls, radius } from '@/theme/tokens';

export type ButtonVariant =
  'primary' | 'secondary' | 'danger-text' | 'danger-outline' | 'white' | 'outline-light';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'large' | 'small';
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  accessibilityHint?: string;
  style?: ViewStyle;
}

const variantStyle: Record<
  ButtonVariant,
  { bg: string; pressed: string; text: string; border?: string }
> = {
  primary: { bg: colors.primary, pressed: colors.primaryPressed, text: colors.white },
  secondary: {
    bg: colors.surface,
    pressed: colors.bg,
    text: colors.label,
    border: colors.inputBorder,
  },
  'danger-text': { bg: 'transparent', pressed: colors.dangerBg, text: colors.dangerText },
  'danger-outline': {
    bg: colors.surface,
    pressed: colors.dangerBg,
    text: colors.dangerText,
    border: colors.dangerBorder,
  },
  white: { bg: colors.white, pressed: '#E4E7EC', text: colors.text },
  'outline-light': {
    bg: 'transparent',
    pressed: 'rgba(255,255,255,0.08)',
    text: colors.white,
    border: 'rgba(255,255,255,0.35)',
  },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'large',
  disabled = false,
  loading = false,
  icon,
  iconRight,
  accessibilityHint,
  style,
}: ButtonProps) {
  const v = variantStyle[variant];
  const inactive = disabled || loading;
  const small = size === 'small';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      hitSlop={small ? 6 : 0}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: small ? 36 : controls.primaryButtonHeight,
          paddingHorizontal: small ? 14 : 20,
          borderRadius: small ? radius.smallButton : radius.button,
          backgroundColor: pressed ? v.pressed : v.bg,
          borderColor: v.border ?? 'transparent',
          borderWidth: v.border ? 1 : 0,
          opacity: inactive && !loading ? 0.45 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.text} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={v.text} /> : null}
          <AppText weight="semibold" size={small ? 14 : 16} color={v.text}>
            {label}
          </AppText>
          {iconRight ? <Icon name={iconRight} size={small ? 16 : 18} color={v.text} /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
