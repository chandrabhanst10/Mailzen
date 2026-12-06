import { useState } from 'react';
import { RefreshControl, StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { ListRow } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { SkeletonBlock } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import {
  useDefaultResume,
  useDesignations,
  useMailConnection,
  useMe,
  useTemplates,
} from '@/api/hooks';
import { errorMessage } from '@/api/errors';
import { Banner } from '@/components/Banner';
import { useAuth } from '@/lib/auth';
import { useLock } from '@/lib/lock';
import { colors, type } from '@/theme/tokens';

export default function SettingsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { signOut, email } = useAuth();
  const lock = useLock();
  const me = useMe();
  const connection = useMailConnection();
  const designations = useDesignations();
  const templates = useTemplates();
  const resume = useDefaultResume();
  const [signingOut, setSigningOut] = useState(false);

  const connected = connection.data?.connected === true;
  const refreshing = connection.isRefetching || designations.isRefetching || templates.isRefetching;

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void connection.refetch();
            void designations.refetch();
            void templates.refetch();
            void me.refetch();
          }}
        />
      }
    >
      <View style={styles.titles}>
        <AppText accessibilityRole="header" style={type.pageTitle}>
          Settings
        </AppText>
        {me.data?.name ? (
          <AppText size={15} weight="semibold">
            {me.data.name}
          </AppText>
        ) : null}
        {email ? (
          <AppText size={13} color={colors.textMuted}>
            {email}
          </AppText>
        ) : null}
      </View>

      {(connection.error ?? designations.error ?? templates.error) ? (
        <Banner
          tone="danger"
          title="Could not load settings"
          message={errorMessage(connection.error ?? designations.error ?? templates.error)}
          actionLabel="Try again"
          onAction={() => {
            void connection.refetch();
            void designations.refetch();
            void templates.refetch();
          }}
        />
      ) : null}

      <View>
        <SectionHeader title="Account" />
        <Card>
          <ListRow
            title="Profile"
            subtitle="Name, email, delete account"
            chevron
            onPress={() => router.push('/profile')}
          />
        </Card>
      </View>

      <View>
        <SectionHeader title="Mail sending" />
        <Card>
          <View style={styles.mailRow}>
            <View style={styles.mailIcon}>
              <Icon name="mail" size={20} color={colors.successText} />
            </View>
            <View style={styles.flex}>
              <AppText weight="semibold" size={15}>
                Gmail via Apps Script
              </AppText>
              {connection.isPending ? (
                <SkeletonBlock width={160} height={12} />
              ) : (
                <AppText size={13} color={colors.textSecondary} numberOfLines={1}>
                  {connected ? connection.data?.senderEmail : 'Mail relay not set up'}
                </AppText>
              )}
            </View>
            {connection.isPending ? null : connected ? (
              <Badge label="Connected" tone="success" />
            ) : (
              <Badge label="Not connected" tone="neutral" />
            )}
          </View>
          <View style={styles.mailAction}>
            <Button
              label={connected ? 'Manage connection' : 'Connect'}
              size="small"
              variant={connected ? 'secondary' : 'primary'}
              onPress={() => router.push('/mail-connection')}
            />
          </View>
        </Card>
      </View>

      <View>
        <SectionHeader title="Content" />
        <Card>
          <ListRow
            title="Resume"
            subtitle="PDF attached to every email"
            value={resume.data ? (resume.data.resume ? 'Uploaded' : 'Missing') : undefined}
            chevron
            onPress={() => router.push('/resume')}
          />
          <ListRow
            title="Designations"
            value={designations.data ? String(designations.data.length) : undefined}
            chevron
            onPress={() => router.push('/designations')}
          />
          <ListRow
            title="Email templates"
            value={templates.data ? String(templates.data.length) : undefined}
            chevron
            divider
            onPress={() => router.push('/templates')}
          />
        </Card>
      </View>

      <View>
        <SectionHeader title="Security" />
        <Card>
          <ListRow
            title="Face ID lock"
            subtitle="Ask for Face ID or passcode when the app opens"
            right={
              <Switch
                accessibilityLabel="Face ID lock"
                value={lock.enabled}
                trackColor={{ true: colors.primary, false: colors.border }}
                onValueChange={(on) =>
                  void lock
                    .setEnabled(on)
                    .then(() => toast.success(on ? 'Face ID lock is on' : 'Face ID lock is off'))
                }
              />
            }
          />
          <ListRow
            title="Sessions & login history"
            chevron
            divider
            onPress={() => router.push('/security')}
          />
          <ListRow
            title="Change password"
            chevron
            divider
            onPress={() => router.push('/security')}
          />
        </Card>
      </View>

      <Card>
        <Button
          label="Sign out"
          variant="danger-text"
          loading={signingOut}
          onPress={() => {
            setSigningOut(true);
            void signOut().finally(() => setSigningOut(false));
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titles: { gap: 2 },
  flex: { flex: 1, gap: 2 },
  mailRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  mailIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mailAction: { paddingHorizontal: 16, paddingBottom: 16, alignItems: 'flex-start' },
});
