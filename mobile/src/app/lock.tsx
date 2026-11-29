import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppIcon } from '@/components/AppIcon';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { useLock } from '@/lib/lock';
import { colors } from '@/theme/tokens';

export default function LockScreen() {
  const { unlock } = useLock();
  const toast = useToast();
  const [busy, setBusy] = useState<'biometric' | 'passcode' | null>(null);

  const run = async (mode: 'biometric' | 'passcode') => {
    setBusy(mode);
    try {
      const ok = await unlock(mode);
      if (!ok) toast.error('Not unlocked. Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={styles.center}>
        <AppIcon />
        <AppText accessibilityRole="header" weight="bold" size={24} color={colors.white}>
          Job Mailer is locked
        </AppText>
        <AppText size={15} color="#D0D5DD">
          Use Face ID to open the app.
        </AppText>
        <View style={styles.glyph} accessibilityElementsHidden importantForAccessibility="no">
          <Icon name="face-id" size={56} color={colors.white} strokeWidth={1.6} />
        </View>
      </View>
      <View style={styles.buttons}>
        <Button
          label="Unlock with Face ID"
          variant="white"
          loading={busy === 'biometric'}
          disabled={busy !== null}
          onPress={() => void run('biometric')}
        />
        <Button
          label="Use passcode"
          variant="outline-light"
          loading={busy === 'passcode'}
          disabled={busy !== null}
          onPress={() => void run('passcode')}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.lockBg, paddingHorizontal: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  glyph: {
    width: 112,
    height: 112,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  buttons: { gap: 12, paddingBottom: 16 },
});
