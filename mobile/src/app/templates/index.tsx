import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { PdfFileCard } from '@/components/PdfFileCard';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SkeletonList } from '@/components/Skeleton';
import { errorMessage } from '@/api/errors';
import { useDesignations, useTemplates } from '@/api/hooks';
import { colors } from '@/theme/tokens';

export default function TemplatesScreen() {
  const router = useRouter();
  const templates = useTemplates();
  const designations = useDesignations();
  const free = (designations.data ?? []).filter((d) => !d.hasTemplate);
  const noDesignations = designations.data?.length === 0;
  const allTaken = !noDesignations && free.length === 0;
  const canCreate = designations.isSuccess && free.length > 0;

  return (
    <Screen
      header={<ScreenHeader title="Email templates" />}
      footer={
        <View style={styles.footer}>
          <Button
            label="New template"
            icon="plus"
            disabled={!canCreate}
            onPress={() => router.push({ pathname: '/templates/[id]', params: { id: 'new' } })}
          />
          {noDesignations ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push('/designations')}
              hitSlop={8}
            >
              <AppText size={13} color={colors.textMuted} style={styles.center}>
                {'Add a designation first. '}
                <AppText size={13} weight="semibold" color={colors.primary}>
                  Open Designations
                </AppText>
              </AppText>
            </Pressable>
          ) : null}
          {allTaken ? (
            <AppText size={13} color={colors.textMuted} style={styles.center}>
              Every designation already has a template. Add a designation to create another.
            </AppText>
          ) : null}
        </View>
      }
    >
      {templates.isError ? (
        <Banner
          tone="danger"
          message={errorMessage(templates.error)}
          actionLabel="Try again"
          onAction={() => void templates.refetch()}
        />
      ) : null}
      {templates.isPending ? (
        <Card>
          <SkeletonList rows={3} />
        </Card>
      ) : null}
      {templates.data?.length === 0 ? (
        <Card style={styles.empty}>
          <Icon name="file" size={24} color={colors.chevron} />
          <AppText weight="semibold" size={15}>
            No templates yet
          </AppText>
          <AppText size={14} color={colors.textSecondary} style={styles.center}>
            A template holds the subject and body for one designation. Your resume comes from Settings.
          </AppText>
        </Card>
      ) : null}
      {templates.data?.map((t) => (
        <Pressable
          key={t.id}
          accessibilityRole="button"
          accessibilityLabel={`${t.designationName} template: ${t.subject}`}
          onPress={() => router.push({ pathname: '/templates/[id]', params: { id: t.id } })}
        >
          {({ pressed }) => (
            <Card style={[styles.card, pressed ? styles.pressed : null]}>
              <View style={styles.cardTop}>
                <View style={styles.flex}>
                  <AppText weight="semibold" size={15}>
                    {t.designationName}
                  </AppText>
                  <AppText size={14} color={colors.textSecondary} numberOfLines={1}>
                    {t.subject}
                  </AppText>
                </View>
                <Icon name="chevron-right" size={18} color={colors.chevron} />
              </View>
              {t.resume ? (
                <PdfFileCard compact fileName={t.resume.fileName} bytes={t.resume.bytes} />
              ) : (
                <AppText size={13} color={colors.textMuted}>
                  Uses your Settings resume
                </AppText>
              )}
            </Card>
          )}
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  footer: { gap: 8 },
  center: { textAlign: 'center' },
  empty: { alignItems: 'center', padding: 24, gap: 6 },
  card: { padding: 16, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pressed: { backgroundColor: colors.bg },
});
