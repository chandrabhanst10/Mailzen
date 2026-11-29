import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SectionHeader } from '@/components/SectionHeader';
import { SkeletonList } from '@/components/Skeleton';
import { FormTextField } from '@/components/FormTextField';
import { useToast } from '@/components/Toast';
import { apiRequest } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { useChangePassword, useLoginHistory } from '@/api/hooks';
import { DEVICE_NAME, useAuth } from '@/lib/auth';
import { formatDateTimeIST } from '@/lib/format';
import { toHistoryRows, type HistoryRow } from '@/lib/loginHistory';
import { setServerFieldError } from '@/lib/formErrors';
import { useIsOffline } from '@/lib/netinfo';
import { colors, controls } from '@/theme/tokens';
import { changePasswordSchema, type ChangePasswordForm } from '@/validation/forms';

export default function SecurityScreen() {
  const toast = useToast();
  const offline = useIsOffline();
  const { endLocalSession } = useAuth();
  const changePassword = useChangePassword();
  const history = useLoginHistory();
  const { control, handleSubmit, setError, setFocus } = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirm: '' },
    mode: 'onTouched',
  });
  const [signingOutAll, setSigningOutAll] = useState(false);

  const rows = useMemo(
    () => toHistoryRows(history.data?.pages.flatMap((p) => p.items) ?? [], DEVICE_NAME),
    [history.data],
  );

  const onChangePassword = handleSubmit((v) =>
    changePassword.mutate(
      { currentPassword: v.currentPassword, newPassword: v.newPassword },
      {
        onSuccess: () => {
          toast.success('Password updated. Sign in again with the new password.');
          void endLocalSession();
        },
        onError: (err) => {
          const onField = setServerFieldError(err, setError, {
            INVALID_CREDENTIALS: 'currentPassword',
            WEAK_PASSWORD: 'newPassword',
          });
          if (!onField) toast.error(errorMessage(err));
        },
      },
    ),
  );

  const onSignOutAll = () =>
    Alert.alert(
      'Sign out of all devices?',
      'Every device, including this one, must sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out all',
          style: 'destructive',
          onPress: () => {
            setSigningOutAll(true);
            apiRequest('/v1/auth/logout-all', { method: 'POST' })
              .then(() => {
                toast.success('Signed out of every device');
                return endLocalSession();
              })
              .catch((err: unknown) => toast.error(errorMessage(err)))
              .finally(() => setSigningOutAll(false));
          },
        },
      ],
    );

  return (
    <Screen header={<ScreenHeader title="Security" />}>
      <View>
        <SectionHeader title="Change password" />
        <Card style={styles.form}>
          <FormTextField
            control={control}
            name="currentPassword"
            label="Current password"
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="password"
            height={controls.formInputHeight}
            returnKeyType="next"
            onSubmitEditing={() => setFocus('newPassword')}
          />
          <FormTextField
            control={control}
            name="newPassword"
            label="New password"
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            height={controls.formInputHeight}
            hint="At least 8 characters. Common passwords are blocked."
            returnKeyType="next"
            onSubmitEditing={() => setFocus('confirm')}
          />
          <FormTextField
            control={control}
            name="confirm"
            label="Confirm new password"
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            height={controls.formInputHeight}
            returnKeyType="go"
            onSubmitEditing={() => void onChangePassword()}
          />
          <Button
            label="Update password"
            onPress={() => void onChangePassword()}
            loading={changePassword.isPending}
            disabled={offline}
          />
          <AppText size={12} color={colors.textMuted}>
            This signs you out on every device.
          </AppText>
        </Card>
      </View>

      <View>
        <SectionHeader title="Login history" />
        {history.isError ? (
          <Banner
            tone="danger"
            message={errorMessage(history.error)}
            actionLabel="Try again"
            onAction={() => void history.refetch()}
          />
        ) : null}
        <Card>
          {history.isPending ? <SkeletonList rows={4} /> : null}
          {history.isSuccess && rows.length === 0 ? (
            <AppText size={14} color={colors.textSecondary} style={styles.empty}>
              No sign-ins yet.
            </AppText>
          ) : null}
          {rows.map((row, i) => (
            <HistoryItem key={row.id} row={row} divider={i > 0} />
          ))}
        </Card>
        {history.hasNextPage ? (
          <Button
            label="Load more"
            variant="secondary"
            size="small"
            style={styles.more}
            loading={history.isFetchingNextPage}
            onPress={() => void history.fetchNextPage()}
          />
        ) : null}
      </View>

      <Button
        label="Sign out of all devices"
        variant="danger-outline"
        onPress={onSignOutAll}
        loading={signingOutAll}
        disabled={offline}
      />
    </Screen>
  );
}

function HistoryItem({ row, divider }: { row: HistoryRow; divider: boolean }) {
  const failed = !row.success;
  const detail = failed
    ? `${row.failures} wrong ${row.failures === 1 ? 'password' : 'passwords'}${row.locked ? ' · locked' : ''} · ${formatDateTimeIST(row.at)}`
    : formatDateTimeIST(row.at);
  return (
    <View
      style={[styles.row, divider ? styles.divider : null, failed ? styles.failedRow : null]}
      accessible
      accessibilityLabel={`${row.deviceName}, ${row.thisDevice ? 'this device' : failed ? 'failed' : 'success'}, ${detail}`}
    >
      <View style={[styles.phone, failed ? styles.phoneFailed : null]}>
        <Icon name="phone" size={18} color={failed ? colors.dangerText : colors.textSecondary} />
      </View>
      <View style={styles.flex}>
        <AppText weight="semibold" size={15} numberOfLines={1}>
          {row.deviceName}
        </AppText>
        <AppText size={12} color={failed ? colors.dangerText : colors.textMuted}>
          {detail}
        </AppText>
      </View>
      {row.thisDevice ? (
        <Badge label="This device" tone="primary" />
      ) : failed ? (
        <Badge label="Failed" tone="danger" icon="warning" />
      ) : (
        <Badge label="Success" tone="success" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  form: { padding: 16, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  failedRow: { backgroundColor: colors.dangerRowTint },
  phone: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.neutralBadgeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneFailed: { backgroundColor: colors.dangerBg },
  empty: { padding: 16 },
  more: { marginTop: 8, alignSelf: 'center' },
});
