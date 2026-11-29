import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { PdfFileCard } from '@/components/PdfFileCard';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SkeletonBlock } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { apiRequest } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { useSend } from '@/api/hooks';
import { preview as previewSchema } from '@/api/schemas';
import { formatDateIST } from '@/lib/format';
import { useIsOffline } from '@/lib/netinfo';
import { sendFormResetStore } from '@/lib/sendForm';
import { newRequestId } from '@/lib/uuid';
import { colors } from '@/theme/tokens';

function param(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? '') : (v ?? '');
}

export default function PreviewScreen() {
  const router = useRouter();
  const toast = useToast();
  const offline = useIsOffline();
  const params = useLocalSearchParams<{
    hrEmail: string;
    company: string;
    designationId: string;
  }>();
  const draft = {
    hrEmail: param(params.hrEmail),
    company: param(params.company),
    designationId: param(params.designationId),
  };
  // One idempotency key per preview screen: double taps or retries never send twice.
  const [clientRequestId] = useState(newRequestId);
  const send = useSend();

  const preview = useQuery({
    queryKey: ['preview', draft.hrEmail, draft.company, draft.designationId],
    queryFn: () =>
      apiRequest('/v1/sends/preview', {
        method: 'POST',
        body: { json: draft },
        schema: previewSchema,
      }),
    staleTime: 0,
    gcTime: 0,
  });

  const onSend = () => {
    send.mutate(
      { ...draft, clientRequestId },
      {
        onSuccess: () => {
          sendFormResetStore.set(sendFormResetStore.get() + 1);
          toast.success('Queued — sending from your Gmail');
          router.dismissTo('/report');
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  };

  const data = preview.data;
  const duplicate = data?.duplicate ?? null;

  return (
    <Screen
      header={<ScreenHeader title="Preview" />}
      footer={
        <View style={styles.buttons}>
          <Button
            label={duplicate ? 'Send anyway' : 'Send now'}
            icon="paper-plane"
            onPress={onSend}
            loading={send.isPending}
            disabled={!data || offline || send.isSuccess}
            accessibilityHint={offline ? "You're offline" : undefined}
          />
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
        </View>
      }
    >
      {preview.isError ? (
        <Banner
          tone="danger"
          title="Could not prepare the preview"
          message={errorMessage(preview.error)}
          actionLabel="Try again"
          onAction={() => void preview.refetch()}
        />
      ) : null}

      {duplicate ? (
        <Banner
          tone="warning"
          title="Already emailed this address"
          message={`You sent to ${draft.hrEmail.toLowerCase()} on ${formatDateIST(duplicate.queuedAt)} for ${duplicate.designationName}.`}
        />
      ) : null}

      <Card style={styles.card}>
        {data ? (
          <>
            <Row label="To" value={data.to} />
            <Row
              label="From"
              value={data.fromName ? `${data.fromName} <${data.from}>` : data.from}
            />
            <Row label="Subject" value={data.subject} strong />
            <View style={styles.bodyWrap}>
              <AppText size={14} lineHeight={21} selectable>
                {data.body}
              </AppText>
            </View>
            <View style={styles.attachment}>
              <PdfFileCard compact fileName={data.resume.fileName} bytes={data.resume.bytes} />
            </View>
          </>
        ) : preview.isPending ? (
          <View style={styles.loading} accessibilityLabel="Loading preview">
            <SkeletonBlock width="70%" />
            <SkeletonBlock width="60%" />
            <SkeletonBlock width="85%" />
            <SkeletonBlock height={120} />
          </View>
        ) : null}
      </Card>
    </Screen>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <AppText size={14} color={colors.textMuted} style={styles.rowLabel}>
        {label}
      </AppText>
      <AppText size={14} weight={strong ? 'semibold' : 'regular'} style={styles.rowValue}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: 10 },
  card: { paddingVertical: 4 },
  row: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  rowLabel: { width: 52 },
  rowValue: { flex: 1 },
  bodyWrap: { padding: 16 },
  attachment: { paddingHorizontal: 16, paddingBottom: 16 },
  loading: { padding: 16, gap: 12 },
});
