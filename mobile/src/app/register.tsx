import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { z } from 'zod';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { errorMessage, isApiError } from '@/api/errors';
import { useAuth } from '@/lib/auth';
import { useIsOffline } from '@/lib/netinfo';
import { colors, spacing } from '@/theme/tokens';

const formSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name.').max(80, 'At most 80 characters.'),
    email: z.email('Enter a valid email address.'),
    password: z.string().min(8, 'At least 8 characters.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    error: 'Passwords do not match.',
  });

type Field = 'name' | 'email' | 'password' | 'confirm';
type FieldErrors = Partial<Record<Field, string>>;
const FIELDS: readonly Field[] = ['name', 'email', 'password', 'confirm'];

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const offline = useIsOffline();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    const parsed = formSchema.safeParse({ name, email: email.trim(), password, confirm });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = FIELDS.find((f) => f === issue.path[0]);
        if (key) next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setProblem(null);
    setBusy(true);
    try {
      // On success the navigator switches to the signed-in screens by itself.
      await register(parsed.data.name, parsed.data.email, parsed.data.password);
    } catch (err: unknown) {
      if (isApiError(err) && err.code === 'EMAIL_TAKEN') setErrors({ email: err.message });
      else if (isApiError(err) && err.code === 'WEAK_PASSWORD')
        setErrors({ password: err.message });
      else setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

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
        <TextField
          label="Full name"
          value={name}
          onChangeText={setName}
          placeholder="Asha Verma"
          autoCapitalize="words"
          textContentType="name"
          autoComplete="name"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
          error={errors.name}
        />
        <TextField
          ref={emailRef}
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
          error={errors.email}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          secureToggle
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
          hint="Common passwords are blocked."
          error={errors.password}
        />
        <TextField
          ref={confirmRef}
          label="Confirm password"
          value={confirm}
          onChangeText={setConfirm}
          placeholder="Type it again"
          secureToggle
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          error={errors.confirm}
        />
        <Button
          label="Create account"
          onPress={() => void submit()}
          loading={busy}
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
