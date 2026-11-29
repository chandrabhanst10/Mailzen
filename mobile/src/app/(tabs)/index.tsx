import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { z } from 'zod';
import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { PdfFileCard } from '@/components/PdfFileCard';
import { Screen } from '@/components/Screen';
import { Select } from '@/components/Select';
import { SkeletonBlock } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useDesignations, useMailConnection, useQuota, useTemplates } from '@/api/hooks';
import { errorMessage } from '@/api/errors';
import { formatLongDateIST } from '@/lib/format';
import { useIsOffline } from '@/lib/netinfo';
import { sendFormResetStore } from '@/lib/sendForm';
import { colors, controls, type } from '@/theme/tokens';

const emailSchema = z.email();

export default function SendScreen() {
  const router = useRouter();
  const offline = useIsOffline();
  const quota = useQuota();
  const connection = useMailConnection();
  const designations = useDesignations();
  const templates = useTemplates();

  const [hrEmail, setHrEmail] = useState('');
  const [company, setCompany] = useState('');
  const [designationId, setDesignationId] = useState<string | null>(null);
  const [touched, setTouched] = useState({ email: false, company: false });

  useEffect(
    () =>
      sendFormResetStore.subscribe(() => {
        setHrEmail('');
        setCompany('');
        setDesignationId(null);
        setTouched({ email: false, company: false });
      }),
    [],
  );

  const options = useMemo(
    () =>
      (designations.data ?? [])
        .filter((d) => d.hasTemplate)
        .map((d) => ({ value: d.id, label: d.name })),
    [designations.data],
  );
  // A designation that lost its template is no longer a valid choice.
  const selectedId = options.some((o) => o.value === designationId) ? designationId : null;
  const template = templates.data?.find((t) => t.designationId === selectedId) ?? null;

  const emailError =
    touched.email && !emailSchema.safeParse(hrEmail.trim()).success
      ? 'Enter a valid email address.'
      : null;
  const companyError =
    touched.company && company.trim().length === 0
      ? 'Company name is required.'
      : company.trim().length > 100
        ? 'Use at most 100 characters.'
        : null;

  const connected = connection.data?.connected === true;
  const valid =
    emailSchema.safeParse(hrEmail.trim()).success &&
    company.trim().length > 0 &&
    company.trim().length <= 100 &&
    selectedId !== null &&
    template !== null;
  const canContinue = valid && connected && !offline;

  const refreshing =
    quota.isRefetching ||
    connection.isRefetching ||
    designations.isRefetching ||
    templates.isRefetching;
  const refresh = () => {
    void quota.refetch();
    void connection.refetch();
    void designations.refetch();
    void templates.refetch();
  };

  const loadError = connection.error ?? designations.error ?? templates.error ?? quota.error;
  const remaining = quota.data?.remaining ?? 0;
  const limit = quota.data?.limit ?? 100;

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      footer={
        <Button
          label="Preview & send"
          iconRight="arrow-right"
          disabled={!canContinue}
          accessibilityHint={
            offline
              ? "You're offline"
              : !connected
                ? 'Connect Gmail first'
                : !valid
                  ? 'Fill in the HR email, company and designation'
                  : undefined
          }
          onPress={() =>
            selectedId &&
            router.push({
              pathname: '/preview',
              params: {
                hrEmail: hrEmail.trim(),
                company: company.trim(),
                designationId: selectedId,
              },
            })
          }
        />
      }
    >
      <View style={styles.titles}>
        <AppText size={13} weight="medium" color={colors.textMuted}>
          {formatLongDateIST()}
        </AppText>
        <AppText accessibilityRole="header" style={type.pageTitle}>
          New application
        </AppText>
      </View>

      {loadError ? (
        <Banner
          tone="danger"
          title="Could not load your data"
          message={errorMessage(loadError)}
          actionLabel="Try again"
          onAction={refresh}
        />
      ) : null}

      {connection.data && !connected ? (
        <Banner
          tone="warning"
          title="Connect Gmail first"
          message="Mail goes out from your Gmail through the Apps Script relay."
          actionLabel="Open Mail connection"
          onAction={() => router.push('/mail-connection')}
          icon="mail"
        />
      ) : null}

      <Card style={styles.quotaCard}>
        <View style={styles.quotaRow}>
          <AppText weight="semibold" size={13} color={colors.label}>
            {"Today's limit"}
          </AppText>
          {quota.isPending ? (
            <SkeletonBlock width={90} height={14} />
          ) : (
            <AppText weight="semibold" size={14}>
              {`${remaining} of ${limit} left`}
            </AppText>
          )}
        </View>
        <View
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityLabel="Today's limit"
          accessibilityValue={{ min: 0, max: limit, now: remaining }}
        >
          <View
            style={[
              styles.fill,
              {
                width: `${limit > 0 ? Math.round((remaining / limit) * 100) : 0}%`,
                backgroundColor: remaining <= 10 ? colors.dangerText : colors.primary,
              },
            ]}
          />
        </View>
      </Card>

      <View style={styles.form}>
        <TextField
          label="HR email"
          value={hrEmail}
          onChangeText={setHrEmail}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          placeholder="hr@company.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          error={emailError}
        />
        <TextField
          label="Company name"
          value={company}
          onChangeText={setCompany}
          onBlur={() => setTouched((t) => ({ ...t, company: true }))}
          placeholder="e.g. Acme Technologies"
          autoCapitalize="words"
          maxLength={100}
          error={companyError}
        />
        <Select
          label="Designation"
          placeholder={designations.isPending ? 'Loading…' : 'Choose a designation'}
          value={selectedId}
          options={options}
          onChange={setDesignationId}
          sheetTitle="Designations with a template"
          empty={
            <View style={styles.empty}>
              <AppText weight="semibold" size={15}>
                No templates yet
              </AppText>
              <AppText size={14} color={colors.textSecondary}>
                Create a template in Settings to send applications.
              </AppText>
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push('/templates')}
                hitSlop={8}
              >
                <AppText weight="semibold" size={14} color={colors.primary}>
                  Create a template in Settings
                </AppText>
              </Pressable>
            </View>
          }
        />
      </View>

      {template ? (
        <Card style={styles.templateCard}>
          <View style={styles.templateHeader}>
            <AppText style={[type.sectionHeader, { color: colors.textMuted }]}>
              Auto-selected template
            </AppText>
            <Badge label="Ready" tone="success" />
          </View>
          <AppText weight="semibold" size={15}>
            {template.subject}
          </AppText>
          <PdfFileCard compact fileName={template.resume.fileName} bytes={template.resume.bytes} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  titles: { gap: 2 },
  quotaCard: { padding: 16, gap: 10 },
  quotaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.neutralBadgeBg, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  form: { gap: 16 },
  empty: { gap: 6, alignItems: 'flex-start', minHeight: controls.minTouch },
  templateCard: { padding: 16, gap: 10 },
  templateHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
