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
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/lib/auth';
import { setServerFieldError } from '@/lib/formErrors';
import { useIsOffline } from '@/lib/netinfo';
import { colors, spacing } from '@/theme/tokens';
import { registerSchema, type RegisterForm } from '@/validation/forms';

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const offline = useIsOffline();
  const [problem, setProblem] = useState<string | null>(null);
  const { control, handleSubmit, setFocus, setError, formState } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirm: '' },
    mode: 'onTouched',
  });

  const submit = handleSubmit(async (values) => {
    setProblem(null);
    try {
      // On success the navigator switches to the signed-in screens by itself.
      await register(values.name, values.email, values.password);
    } catch (err: unknown) {
      const onField = setServerFieldError(err, setError, {
        EMAIL_TAKEN: 'email',
        WEAK_PASSWORD: 'password',
      });
      if (!onField) setProblem(errorMessage(err));
    }
  });

  return (
    <Screen header={<ScreenHeader title="Create account" />} edges={['top', 'bottom']}>
      <View style={styles.titles}>
        <AppText accessibilityRole="header" weight="bold" size={26} lineHeight={32}>
          Start sending applications
        </AppText>
        <AppText size={15} color={colors.textSecondary}>
          Your name is shown as the sender on every email you send.
        </AppText>
      </View>

      {problem ? <Banner tone="danger" message={problem} /> : null}

      <View style={styles.form}>
        <FormTextField
          control={control}
          name="name"
          label="Full name"
          placeholder="Asha Verma"
          autoCapitalize="words"
          textContentType="name"
          autoComplete="name"
          returnKeyType="next"
          onSubmitEditing={() => setFocus('email')}
        />
        <FormTextField
          control={control}
          name="email"
          label="Email"
          placeholder="you@gmail.com"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => setFocus('password')}
        />
        <FormTextField
          control={control}
          name="password"
          label="Password"
          placeholder="At least 8 characters"
          secureToggle
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="next"
          onSubmitEditing={() => setFocus('confirm')}
          hint="Common passwords are blocked."
        />
        <FormTextField
          control={control}
          name="confirm"
          label="Confirm password"
          placeholder="Type it again"
          secureToggle
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        <Button
          label="Create account"
          onPress={() => void submit()}
          loading={formState.isSubmitting}
          disabled={offline}
          accessibilityHint={offline ? "You're offline" : undefined}
        />
      </View>

      <View style={styles.footer}>
        <AppText size={14} color={colors.textSecondary}>
          Already have an account?
        </AppText>
        <Button label="Sign in" variant="secondary" size="small" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titles: { gap: 6, marginTop: spacing.screen / 2 },
  form: { gap: 16 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
});
