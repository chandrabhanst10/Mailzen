import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/AppIcon';
import { AppText } from '@/components/AppText';
import { colors } from '@/theme/tokens';

/** Scaffold placeholder; replaced by the tab layout in feature 12. */
export default function Index() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.center}>
        <AppIcon />
        <AppText weight="bold" size={20}>
          Job Mailer
        </AppText>
        <AppText color={colors.textMuted}>Scaffold ready.</AppText>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
});
