import { StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { colors } from '@/theme/tokens';

/** 56×56 primary rounded square with a white paper-plane. */
export function AppIcon({ size = 56 }: { size?: number }) {
  return (
    <View
      style={[styles.box, { width: size, height: size, borderRadius: size * 0.28 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name="paper-plane" size={size * 0.48} color={colors.white} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
