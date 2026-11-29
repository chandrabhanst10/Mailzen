import { Alert, StyleSheet, View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { FormTextField } from '@/components/FormTextField';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SectionHeader } from '@/components/SectionHeader';
import { SkeletonBlock } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { errorMessage } from '@/api/errors';
import { useDeleteAccount, useMe, useUpdateProfile } from '@/api/hooks';
import type { AuthUser } from '@/api/schemas';
import { useAuth } from '@/lib/auth';
import { formatDateTimeIST } from '@/lib/format';
import { setServerFieldError } from '@/lib/formErrors';
import { useIsOffline } from '@/lib/netinfo';
import { colors, controls } from '@/theme/tokens';
import {
  deleteAccountSchema,
  profileSchema,
  type DeleteAccountForm,
  type ProfileForm,
} from '@/validation/forms';

export default function ProfileScreen() {
  const me = useMe();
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
          {me.data ? (
            // Keyed so the form starts from the saved name.
            <DetailsForm key={me.data.name} user={me.data} />
          ) : (
            <SkeletonBlock width={200} height={16} />
          )}
        </Card>
      </View>
      <DeleteAccount />
    </Screen>
  );
}

function DetailsForm({ user }: { user: AuthUser }) {
  const toast = useToast();
  const offline = useIsOffline();
  const update = useUpdateProfile();
  const { control, handleSubmit, setError, formState } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name },
    mode: 'onChange',
  });

  const save = handleSubmit((v) =>
    update.mutate(v, {
      onSuccess: () => toast.success('Name saved'),
      onError: (err) => {
        if (!setServerFieldError(err, setError, { VALIDATION_ERROR: 'name' })) {
          toast.error(errorMessage(err));
        }
      },
    }),
  );

  return (
    <>
      <FormTextField
        control={control}
        name="name"
        label="Full name"
        placeholder="Your name"
        autoCapitalize="words"
        textContentType="name"
        height={controls.formInputHeight}
        hint="Shown as the sender name on your emails."
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <Button
        label="Save name"
        size="small"
        onPress={() => void save()}
        loading={update.isPending}
        disabled={!formState.isDirty || offline}
      />
      <View style={styles.readOnly}>
        <AppText size={13} color={colors.textMuted}>
          Email
        </AppText>
        <AppText size={15}>{user.email}</AppText>
      </View>
      <AppText size={12} color={colors.textMuted}>
        Member since {formatDateTimeIST(user.createdAt)}
      </AppText>
    </>
  );
}

function DeleteAccount() {
  const toast = useToast();
  const offline = useIsOffline();
  const { endLocalSession } = useAuth();
  const del = useDeleteAccount();
  const { control, handleSubmit, setError } = useForm<DeleteAccountForm>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '' },
  });

  const confirmDelete = handleSubmit((v) =>
    Alert.alert(
      'Delete your account?',
      'Your designations, templates, resumes and send history are deleted for good. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: () =>
            del.mutate(v, {
              onSuccess: () => {
                toast.success('Your account was deleted');
                void endLocalSession();
              },
              onError: (err) => {
                if (!setServerFieldError(err, setError, { INVALID_CREDENTIALS: 'password' })) {
                  toast.error(errorMessage(err));
                }
              },
            }),
        },
      ],
    ),
  );

  return (
    <View>
      <SectionHeader title="Delete account" />
      <Card style={styles.form}>
        <AppText size={14} color={colors.textSecondary}>
          Deletes your account and everything in it, including stored resumes. Emails already sent
          stay in your Gmail.
        </AppText>
        <FormTextField
          control={control}
          name="password"
          label="Password"
          secureToggle
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          height={controls.formInputHeight}
        />
        <Button
          label="Delete my account"
          variant="danger-outline"
          onPress={() => void confirmDelete()}
          loading={del.isPending}
          disabled={offline}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { padding: 16, gap: 14 },
  readOnly: { gap: 2 },
});
