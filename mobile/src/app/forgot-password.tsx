import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { z } from 'zod';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/Toast';
import { errorMessage, isApiError } from '@/api/errors';
import { useForgotPassword, useResetPassword } from '@/api/hooks';
import { useIsOffline } from '@/lib/netinfo';
import { colors } from '@/theme/tokens';

const emailSchema = z.email('Enter a valid email address.');

/** Step 1: ask for a code by email. Step 2: enter the code and a new password. */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const toast = useToast();
  const offline = useIsOffline();
  const forgot = useForgotPassword();
  const reset = useResetPassword();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{
    email?: string;
    code?: string;
    password?: string;
    confirm?: string;
  }>({});
  const [problem, setProblem] = useState<string | null>(null);

  const requestCode = () => {
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      setErrors({ email: parsed.error.issues[0]?.message });
      return;
    }
    setErrors({});
    setProblem(null);
    forgot.mutate(
      { email: parsed.data },
      {
        onSuccess: () => {
          setStep('code');
          toast.success('If that email has an account, a code is on its way.');
        },
        onError: (err) => setProblem(errorMessage(err)),
      },
    );
  };

  const submitReset = () => {
    const next: typeof errors = {};
    if (!/^\d{6}$/.test(code)) next.code = 'Enter the 6-digit code from the email.';
    if (password.length < 8) next.password = 'At least 8 characters.';
    if (password !== confirm) next.confirm = 'Passwords do not match.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setProblem(null);
    reset.mutate(
      { email: email.trim(), code, newPassword: password },
      {
        onSuccess: () => {
          toast.success('Password changed. Sign in with your new password.');
          router.back();
        },
        onError: (err) => {
          if (isApiError(err) && err.code === 'INVALID_RESET_CODE')
            setErrors({ code: err.message });
          else if (isApiError(err) && err.code === 'WEAK_PASSWORD') {
            setErrors({ password: err.message });
          } else setProblem(errorMessage(err));
        },
      },
    );
  };

  return (
    <Screen header={<ScreenHeader title="Reset password" />} edges={['top', 'bottom']}>
      <AppText size={15} color={colors.textSecondary}>
        {step === 'email'
          ? 'Enter the email you signed up with. We will send you a 6-digit code.'
          : `Enter the code sent to ${email.trim()}. It expires in 15 minutes.`}
      </AppText>

      {problem ? <Banner tone="danger" message={problem} /> : null}

      {step === 'email' ? (
        <View style={styles.form}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@gmail.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            autoComplete="email"
            returnKeyType="send"
            onSubmitEditing={requestCode}
            error={errors.email}
          />
          <Button
            label="Send code"
            onPress={requestCode}
            loading={forgot.isPending}
            disabled={offline}
          />
        </View>
      ) : (
        <View style={styles.form}>
          <TextField
            label="Code"
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            error={errors.code}
          />
          <TextField
            label="New password"
            value={password}
            onChangeText={setPassword}
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            autoComplete="new-password"
            hint="At least 8 characters. Common passwords are blocked."
            error={errors.password}
          />
          <TextField
            label="Confirm new password"
            value={confirm}
            onChangeText={setConfirm}
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={submitReset}
            error={errors.confirm}
          />
          <Button
            label="Set new password"
            onPress={submitReset}
            loading={reset.isPending}
            disabled={offline}
          />
          <Button
            label="Send a new code"
            variant="secondary"
            size="small"
            onPress={requestCode}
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
