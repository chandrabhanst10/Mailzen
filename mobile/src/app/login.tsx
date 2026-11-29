import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { z } from 'zod';
import { AppIcon } from '@/components/AppIcon';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { isApiError, errorMessage } from '@/api/errors';
import { useAuth } from '@/lib/auth';
import { formatTimeIST } from '@/lib/format';
import { useIsOffline } from '@/lib/netinfo';
import { colors, spacing } from '@/theme/tokens';

const formSchema = z.object({
  email: z.email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

type Problem =
  | { kind: 'attempts'; left: number }
  | { kind: 'locked'; until: string }
  | { kind: 'error'; message: string };

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const offline = useIsOffline();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [problem, setProblem] = useState<Problem | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    const parsed = formSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      const errs: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'email' || key === 'password') errs[key] ??= issue.message;
      }
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setProblem(null);
    setBusy(true);
    try {
      await signIn(parsed.data.email, parsed.data.password);
    } catch (err: unknown) {
      if (
        isApiError(err) &&
        err.code === 'ACCOUNT_LOCKED' &&
        typeof err.details.lockUntil === 'string'
      ) {
        setProblem({ kind: 'locked', until: formatTimeIST(new Date(err.details.lockUntil)) });
      } else if (
        isApiError(err) &&
        err.code === 'INVALID_CREDENTIALS' &&
        typeof err.details.attemptsLeft === 'number'
      ) {
        setProblem({ kind: 'attempts', left: err.details.attemptsLeft });
      } else {
        setProblem({ kind: 'error', message: errorMessage(err) });
      }
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen padding={spacing.screenLogin} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <AppIcon />
        <View style={styles.titles}>
          <AppText accessibilityRole="header" weight="bold" size={30} lineHeight={36}>
            Welcome back
          </AppText>
          <AppText size={16} color={colors.textSecondary}>
            Sign in to send job applications from your Gmail.
          </AppText>
        </View>
      </View>

      {problem?.kind === 'attempts' ? (
        <Banner
          tone="warning"
          title={`${problem.left} ${problem.left === 1 ? 'attempt' : 'attempts'} left`}
          message="After 5 wrong passwords, sign-in locks for 15 minutes."
        />
      ) : null}
      {problem?.kind === 'locked' ? (
        <Banner
          tone="danger"
          title={`Locked until ${problem.until}`}
          message="Too many wrong passwords. Try again after that time."
          icon="lock"
        />
      ) : null}
      {problem?.kind === 'error' ? <Banner tone="danger" message={problem.message} /> : null}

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
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          error={fieldErrors.email}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secureToggle
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          error={fieldErrors.password}
        />
        <Button
          label="Sign in"
          onPress={() => void submit()}
          loading={busy}
          disabled={offline}
          accessibilityHint={offline ? "You're offline" : undefined}
        />
      </View>

      <View style={styles.footer}>
        <Button
          label="Forgot password?"
          variant="secondary"
          size="small"
          onPress={() => router.push('/forgot-password')}
        />
        <View style={styles.signUpRow}>
          <AppText size={14} color={colors.textSecondary}>
            New here?
          </AppText>
          <Button
            label="Create account"
            variant="secondary"
            size="small"
            onPress={() => router.push('/register')}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { gap: 20, marginTop: 32, marginBottom: 8 },
  titles: { gap: 6 },
  form: { gap: 16 },
  footer: { gap: 16, marginTop: 24, alignItems: 'center' },
  signUpRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
