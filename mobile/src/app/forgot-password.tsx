import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { FormTextField } from '@/components/FormTextField';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useToast } from '@/components/Toast';
import { errorMessage } from '@/api/errors';
import { useForgotPassword, useResetPassword } from '@/api/hooks';
import { setServerFieldError } from '@/lib/formErrors';
import { useIsOffline } from '@/lib/netinfo';
import { colors } from '@/theme/tokens';
import { forgotSchema, resetSchema, type ForgotForm, type ResetForm } from '@/validation/forms';

/** Step 1: ask for a code by email. Step 2: enter the code and a new password. */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const toast = useToast();
  const offline = useIsOffline();
  const forgot = useForgotPassword();
  const reset = useResetPassword();
  const [email, setEmail] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const emailForm = useForm<ForgotForm>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
    mode: 'onTouched',
  });
  const resetForm = useForm<ResetForm>({
    resolver: zodResolver(resetSchema),
    defaultValues: { code: '', newPassword: '', confirm: '' },
    mode: 'onTouched',
  });

  const sendCode = (to: string) => {
    setProblem(null);
    forgot.mutate(
      { email: to },
      {
        onSuccess: () => {
          setEmail(to);
          toast.success('If that email has an account, a code is on its way.');
        },
        onError: (err) => setProblem(errorMessage(err)),
      },
    );
  };

  const requestCode = emailForm.handleSubmit((v) => sendCode(v.email));

  const submitReset = resetForm.handleSubmit((v) => {
    if (!email) return;
    setProblem(null);
    reset.mutate(
      { email, code: v.code, newPassword: v.newPassword },
      {
        onSuccess: () => {
          toast.success('Password changed. Sign in with your new password.');
          router.back();
        },
        onError: (err) => {
          const onField = setServerFieldError(err, resetForm.setError, {
            INVALID_RESET_CODE: 'code',
            WEAK_PASSWORD: 'newPassword',
          });
          if (!onField) setProblem(errorMessage(err));
        },
      },
    );
  });

  return (
    <Screen header={<ScreenHeader title="Reset password" />} edges={['top', 'bottom']}>
      <AppText size={15} color={colors.textSecondary}>
        {email === null
          ? 'Enter the email you signed up with. We will send you a 6-digit code.'
          : `Enter the code sent to ${email}. It expires in 15 minutes.`}
      </AppText>

      {problem ? <Banner tone="danger" message={problem} /> : null}

      {email === null ? (
        <View style={styles.form}>
          <FormTextField
            control={emailForm.control}
            name="email"
            label="Email"
            placeholder="you@gmail.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            autoComplete="email"
            returnKeyType="send"
            onSubmitEditing={() => void requestCode()}
          />
          <Button
            label="Send code"
            onPress={() => void requestCode()}
            loading={forgot.isPending}
            disabled={offline}
          />
        </View>
      ) : (
        <View style={styles.form}>
          <FormTextField
            control={resetForm.control}
            name="code"
            label="Code"
            placeholder="123456"
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            transform={(v) => v.replace(/\D/g, '').slice(0, 6)}
          />
          <FormTextField
            control={resetForm.control}
            name="newPassword"
            label="New password"
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            autoComplete="new-password"
            returnKeyType="next"
            onSubmitEditing={() => resetForm.setFocus('confirm')}
            hint="At least 8 characters. Common passwords are blocked."
          />
          <FormTextField
            control={resetForm.control}
            name="confirm"
            label="Confirm new password"
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={() => void submitReset()}
          />
          <Button
            label="Set new password"
            onPress={() => void submitReset()}
            loading={reset.isPending}
            disabled={offline}
          />
          <Button
            label="Send a new code"
            variant="secondary"
            size="small"
            onPress={() => sendCode(email)}
            loading={forgot.isPending}
            disabled={offline}
          />
          <AppText size={12} color={colors.textMuted}>
            Changing your password signs you out on every device.
          </AppText>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
});
