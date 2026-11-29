import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SectionHeader } from '@/components/SectionHeader';
import { SkeletonList } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/Toast';
import { errorMessage } from '@/api/errors';
import { useDeleteMailConnection, useMailConnection, useSaveMailConnection } from '@/api/hooks';
import { formatDateIST } from '@/lib/format';
import { useIsOffline } from '@/lib/netinfo';
import { colors, controls } from '@/theme/tokens';

const URL_PREFIX = 'https://script.google.com/macros/s/';

const STEPS = [
  'Open script.google.com and create a new project.',
  'Replace the code with apps-script/Code.gs from the repo and save.',
  'Project Settings → Script Properties → add RELAY_SECRET with your secret.',
  'Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.',
  'Copy the web app URL that ends in /exec and paste it below with the secret.',
];

export default function MailConnectionScreen() {
  const toast = useToast();
  const offline = useIsOffline();
  const connection = useMailConnection();
  const save = useSaveMailConnection();
  const remove = useDeleteMailConnection();
  const [scriptUrl, setScriptUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [showForm, setShowForm] = useState(false);

  const connected = connection.data?.connected === true;
  const url = scriptUrl.trim();
  const urlError =
    url.length > 0 && !(url.startsWith(URL_PREFIX) && url.endsWith('/exec'))
      ? 'Use the web app URL: https://script.google.com/macros/s/…/exec'
      : null;
  const secretError =
    secret.length > 0 && secret.length < 16 ? 'The secret must be at least 16 characters.' : null;
  const valid = url.length > 0 && !urlError && secret.length >= 16;

  const connect = () =>
    save.mutate(
      { scriptUrl: url, secret },
      {
        onSuccess: (res) => {
          toast.success(`Connected — sending as ${res.senderEmail ?? 'your Gmail'}`);
          setScriptUrl('');
          setSecret('');
          setShowForm(false);
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    );

  const disconnect = () =>
    Alert.alert('Disconnect Gmail?', 'The app will stop sending until you connect again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: () =>
          remove.mutate(undefined, {
            onSuccess: () => toast.success('Gmail disconnected'),
            onError: (err) => toast.error(errorMessage(err)),
          }),
      },
    ]);

  const form = (
    <View style={styles.form}>
      <TextField
        label="Apps Script web app URL"
        value={scriptUrl}
        onChangeText={setScriptUrl}
        placeholder="https://script.google.com/macros/s/…/exec"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        height={controls.formInputHeight}
        error={urlError}
      />
      <TextField
        label="Secret"
        value={secret}
        onChangeText={setSecret}
        placeholder="The RELAY_SECRET value"
        secureToggle
        autoCapitalize="none"
        autoCorrect={false}
        height={controls.formInputHeight}
        error={secretError}
      />
      <Button
        label="Connect & test"
        onPress={connect}
        loading={save.isPending}
        disabled={!valid || offline}
        accessibilityHint={offline ? "You're offline" : 'Pings the relay, then saves it encrypted'}
      />
    </View>
  );

  return (
    <Screen header={<ScreenHeader title="Mail connection" />}>
      {connection.isPending ? (
        <Card>
          <SkeletonList rows={2} />
        </Card>
      ) : null}
      {connection.isError ? (
        <Banner
          tone="danger"
          message={errorMessage(connection.error)}
          actionLabel="Try again"
          onAction={() => void connection.refetch()}
        />
      ) : null}

      {connected ? (
        <Card style={styles.connected}>
          <View style={styles.connectedTop}>
            <View style={styles.flex}>
              <AppText size={13} color={colors.textMuted}>
                Sending as
              </AppText>
              <AppText weight="semibold" size={16}>
                {connection.data?.senderEmail}
              </AppText>
              {connection.data?.connectedAt ? (
                <AppText size={12} color={colors.textMuted}>
                  {`Connected on ${formatDateIST(connection.data.connectedAt)}`}
                </AppText>
              ) : null}
            </View>
            <Badge label="Connected" tone="success" />
          </View>
          <Button
            label="Test connection"
            variant="secondary"
            onPress={() => setShowForm((s) => !s)}
            accessibilityHint="Enter the URL and secret to ping the relay again"
          />
          <Button
            label="Disconnect"
            variant="danger-text"
            onPress={disconnect}
            loading={remove.isPending}
          />
        </Card>
      ) : null}

      {connected && showForm ? (
        <Card style={styles.formCard}>
          <AppText size={14} color={colors.textSecondary}>
            For safety the app never reads back the saved URL or secret. Enter them again to test
            and re-save the connection.
          </AppText>
          {form}
        </Card>
      ) : null}

      {connection.data && !connected ? <Card style={styles.formCard}>{form}</Card> : null}

      <View>
        <SectionHeader title="Set up the relay" />
        <Card style={styles.steps}>
          {STEPS.map((step, i) => (
            <View key={step} style={styles.step}>
              <View style={styles.stepNumber}>
                <AppText weight="semibold" size={12} color={colors.primary}>
                  {String(i + 1)}
                </AppText>
              </View>
              <AppText size={14} color={colors.textSecondary} style={styles.flex}>
                {step}
              </AppText>
            </View>
          ))}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: 16 },
  formCard: { padding: 16, gap: 16 },
  connected: { padding: 16, gap: 12 },
  connectedTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  steps: { padding: 16, gap: 12 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primaryTintBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
