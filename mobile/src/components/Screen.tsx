import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme/tokens';

interface ScreenProps {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  padding?: number;
  edges?: Edge[];
  refreshControl?: ScrollViewProps['refreshControl'];
}

/** Safe-area aware page with an optional pinned header and footer. */
export function Screen({
  children,
  header,
  footer,
  scroll = true,
  padding = spacing.screen,
  edges = ['top'],
  refreshControl,
}: ScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {header}
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[styles.content, { padding }]}
            keyboardShouldPersistTaps="handled"
            refreshControl={refreshControl}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, { paddingHorizontal: padding }]}>{children}</View>
        )}
        {footer ? (
          <View style={[styles.footer, { paddingHorizontal: padding }]}>{footer}</View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: { gap: 16, paddingBottom: 32 },
  footer: { paddingTop: 12, paddingBottom: 12, backgroundColor: colors.bg },
});
