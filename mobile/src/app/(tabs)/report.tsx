import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { SkeletonList } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/Toast';
import { errorMessage } from '@/api/errors';
import { useRetrySend, useSends } from '@/api/hooks';
import type { SendItem } from '@/api/schemas';
import { formatDateTimeIST } from '@/lib/format';
import { useIsOffline } from '@/lib/netinfo';
import { describeSendError } from '@/lib/sendErrors';
import { useDebounced } from '@/lib/useDebounced';
import { colors, controls, radius, spacing, type } from '@/theme/tokens';

const FILTERS = [
  { label: 'All', value: '' },
  { label: 'Sent', value: 'sent' },
  { label: 'Failed', value: 'failed' },
  { label: 'Queued', value: 'queued,processing' },
] as const;

export default function ReportScreen() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('');
  const q = useDebounced(search.trim(), 300);
  const sends = useSends(q, filter);
  const items = useMemo(() => sends.data?.pages.flatMap((p) => p.items) ?? [], [sends.data]);
  const summary = sends.data?.pages[0]?.summary;

  const header = (
    <View style={styles.header}>
      <AppText accessibilityRole="header" style={type.pageTitle}>
        Sent report
      </AppText>
      <TextField
        label="Search"
        hideLabel
        value={search}
        onChangeText={setSearch}
        placeholder="Search email, company or designation"
        height={controls.searchHeight}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        left={<Icon name="search" size={18} color={colors.placeholder} />}
      />
      <View style={styles.stats}>
        <Stat label="Total sent" value={summary?.total} />
        <Stat label="Today" value={summary?.today} />
        <Stat label="Failed" value={summary?.failed} danger />
      </View>
      <View style={styles.pills} accessibilityRole="tablist">
        {FILTERS.map((f) => {
          const selected = f.value === filter;
          return (
            <Pressable
              key={f.label}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setFilter(f.value)}
              style={[styles.pill, selected ? styles.pillSelected : null]}
            >
              <AppText weight="semibold" size={13} color={selected ? colors.white : colors.label}>
                {f.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {sends.isError ? (
        <Banner
          tone="danger"
          title="Could not load the report"
          message={errorMessage(sends.error)}
          actionLabel="Try again"
          onAction={() => void sends.refetch()}
        />
      ) : null}
      {sends.isPending ? (
        <Card>
          <SkeletonList rows={5} />
        </Card>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => (
          <SendRow item={item} first={index === 0} last={index === items.length - 1} />
        )}
        ListEmptyComponent={
          sends.isSuccess ? (
            <Card style={styles.empty}>
              <Icon name="mail" size={24} color={colors.chevron} />
              <AppText weight="semibold" size={15}>
                {q || filter ? 'No matching emails' : 'No emails sent yet'}
              </AppText>
              <AppText size={14} color={colors.textSecondary} style={styles.center}>
                {q || filter
                  ? 'Try another search or filter.'
                  : 'Applications you send from the Send tab appear here.'}
              </AppText>
            </Card>
          ) : undefined
        }
        ListFooterComponent={
          sends.isFetchingNextPage ? (
            <View style={styles.more}>
              <SkeletonList rows={1} />
            </View>
          ) : undefined
        }
        onEndReached={() => {
          if (sends.hasNextPage && !sends.isFetchingNextPage) void sends.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={sends.isRefetching && !sends.isFetchingNextPage}
            onRefresh={() => void sends.refetch()}
          />
        }
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}

function Stat({
  label,
  value,
  danger = false,
}: {
  label: string;
  value?: number;
  danger?: boolean;
}) {
  return (
    <Card style={styles.stat} accessible accessibilityLabel={`${label}: ${value ?? 'loading'}`}>
      <AppText size={12} weight="medium" color={colors.textMuted}>
        {label}
      </AppText>
      <AppText
        weight="bold"
        size={22}
        lineHeight={28}
        color={danger ? colors.dangerText : colors.text}
      >
        {value ?? '–'}
      </AppText>
    </Card>
  );
}

function SendRow({ item, first, last }: { item: SendItem; first: boolean; last: boolean }) {
  const offline = useIsOffline();
  const toast = useToast();
  const retry = useRetrySend();
  const failed = item.status === 'failed';
  const time = formatDateTimeIST(item.sentAt ?? item.queuedAt);
  const failedLine =
    item.attempts >= 3
      ? `Failed after 3 retries · ${describeSendError(item.lastError)} · ${time}`
      : `Failed · ${describeSendError(item.lastError)} · ${time}`;

  return (
    <View
      style={[
        styles.row,
        first ? styles.rowFirst : styles.rowDivider,
        last ? styles.rowLast : null,
        failed ? styles.rowFailed : null,
      ]}
    >
      <View style={styles.rowMain}>
        <AppText weight="semibold" size={15} numberOfLines={1}>
          {item.company}
        </AppText>
        <AppText size={13} color={colors.textSecondary} numberOfLines={1}>
          {`${item.hrEmail} · ${item.designationName}`}
        </AppText>
        <AppText size={12} color={failed ? colors.dangerText : colors.textMuted}>
          {failed ? failedLine : time}
        </AppText>
      </View>
      <View style={styles.rowRight}>
        {item.status === 'sent' ? <Badge label="Sent" tone="success" /> : null}
        {item.status === 'queued' ? <Badge label="Queued" tone="neutral" /> : null}
        {item.status === 'processing' ? <Badge label="Processing" tone="neutral" /> : null}
        {failed ? (
          <Button
            label="Retry"
            size="small"
            variant="danger-outline"
            loading={retry.isPending}
            disabled={offline}
            accessibilityHint={`Retry the email to ${item.hrEmail}`}
            onPress={() =>
              retry.mutate(item.id, {
                onSuccess: () => toast.success('Queued again — sending from your Gmail'),
                onError: (err) => toast.error(errorMessage(err)),
              })
            }
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.screen, paddingBottom: 32 },
  header: { gap: 16, marginBottom: 16 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, padding: 12, gap: 2 },
  pills: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  pillSelected: { backgroundColor: colors.text, borderColor: colors.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: colors.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  rowLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
  },
  rowFailed: { backgroundColor: colors.dangerRowTint },
  rowMain: { flex: 1, gap: 2 },
  rowRight: { alignItems: 'flex-end', gap: 8 },
  empty: { alignItems: 'center', padding: 24, gap: 6 },
  center: { textAlign: 'center' },
  more: { marginTop: 8 },
});
