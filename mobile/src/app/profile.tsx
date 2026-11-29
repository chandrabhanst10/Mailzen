import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SectionHeader } from '@/components/SectionHeader';
import { SkeletonBlock } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/Toast';
import { errorMessage, isApiError } from '@/api/errors';
import { useDeleteAccount, useMe, useUpdateProfile } from '@/api/hooks';
import { useAuth } from '@/lib/auth';
import { formatDateTimeIST } from '@/lib/format';
import { useIsOffline } from '@/lib/netinfo';
import { colors, controls } from '@/theme/tokens';

export default function ProfileScreen() {
  const toast = useToast();
  const offline = useIsOffline();
  const { endLocalSession } = useAuth();
  const me = useMe();
  const update = useUpdateProfile();
  const del = useDeleteAccount();
  // null = the field still shows the saved name.
  const [draftName, setDraftName] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const savedName = me.data?.name ?? '';
  const name = draftName ?? savedName;
  const dirty = draftName !== null && draftName.trim() !== savedName;

  const saveName = () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setNameError('Enter your name.');
      return;
    }
    setNameError(null);
    update.mutate(
      { name: trimmed },
      {
        onSuccess: () => {
          setDraftName(null);
          toast.success('Name saved');
        },
        onError: (err) => setNameError(errorMessage(err)),
      },
    );
  };

  const confirmDelete = () => {
    setPasswordError(null);
    if (password.length === 0) {
      setPasswordError('Enter your password to confirm.');
      return;
    }
    Alert.alert(
      'Delete your account?',
      'Your designations, templates, resumes and send history are deleted for good. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: () =>
            del.mutate(
              { password },
              {
                onSuccess: () => {
                  toast.success('Your account was deleted');
                  void endLocalSession();
                },
                onError: (err) => {
                  if (isApiError(err) && err.code === 'INVALID_CREDENTIALS') {
                    setPasswordError(err.message);
                  } else toast.error(errorMessage(err));
                },
              },
            ),
        },
      ],
    );
  };

  return (
    <Screen header={<ScreenHeader title="Profile" />}>
      {me.isError ? (
        <Banner
          tone="danger"
          message={errorMessage(me.error)}
          actionLabel="Try again"
          onAction={() => void me.refetch()}
        />
      ) : null}

      <View>
        <SectionHeader title="Your details" />
        <Card style={styles.form}>
          {me.isPending ? (
            <SkeletonBlock width={200} height={16} />
          ) : (
            <>
              <TextField
                label="Full name"
                value={name}
                onChangeText={setDraftName}
                placeholder="Your name"
                autoCapitalize="words"
                textContentType="name"
                height={controls.formInputHeight}
                hint="Shown as the sender name on your emails."
                error={nameError}
              />
              <Button
                label="Save name"
                size="small"
                onPress={saveName}
                loading={update.isPending}
                disabled={!dirty || offline}
              />
              <View style={styles.readOnly}>
                <AppText size={13} color={colors.textMuted}>
                  Email
                </AppText>
                <AppText size={15}>{me.data?.email}</AppText>
              </View>
              {me.data ? (
                <AppText size={12} color={colors.textMuted}>
                  Member since {formatDateTimeIST(me.data.createdAt)}
                </AppText>
              ) : null}
            </>
          )}
        </Card>
      </View>

      <View>
        <SectionHeader title="Delete account" />
        <Card style={styles.form}>
          <AppText size={14} color={colors.textSecondary}>
            Deletes your account and everything in it, including stored resumes. Emails already sent
            stay in your Gmail.
          </AppText>
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="password"
            height={controls.formInputHeight}
            error={passwordError}
          />
          <Button
            label="Delete my account"
            variant="danger-outline"
            onPress={confirmDelete}
            loading={del.isPending}
            disabled={offline}
          />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { padding: 16, gap: 14 },
  readOnly: { gap: 2 },
});
