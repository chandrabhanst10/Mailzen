import { Alert, StyleSheet, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { PdfFileCard } from '@/components/PdfFileCard';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SkeletonBlock } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { errorMessage } from '@/api/errors';
import { useDefaultResume, useDeleteDefaultResume, useUploadDefaultResume } from '@/api/hooks';
import { formatDateTimeIST } from '@/lib/format';
import { useIsOffline } from '@/lib/netinfo';
import { colors } from '@/theme/tokens';
import { pickedPdf } from '@/validation/forms';

export default function ResumeScreen() {
  const toast = useToast();
  const offline = useIsOffline();
  const query = useDefaultResume();
  const upload = useUploadDefaultResume();
  const remove = useDeleteDefaultResume();
  const resume = query.data?.resume ?? null;

  const choose = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    if (asset.mimeType && asset.mimeType !== 'application/pdf') {
      toast.error('Choose a PDF file.');
      return;
    }
    const file = pickedPdf.safeParse({ uri: asset.uri, name: asset.name, size: asset.size ?? 0 });
    if (!file.success) {
      toast.error(file.error.issues[0]?.message ?? 'Choose a PDF up to 5 MB.');
      return;
    }
    upload.mutate(
      { uri: file.data.uri, name: file.data.name },
      {
        onSuccess: () => toast.success('Resume saved'),
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  };

  const confirmRemove = () =>
    Alert.alert(
      'Remove resume?',
      'Emails will not have a PDF until you upload a new one, unless a template has its own.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            remove.mutate(undefined, {
              onSuccess: () => toast.success('Resume removed'),
              onError: (err) => toast.error(errorMessage(err)),
            }),
        },
      ],
    );

  return (
    <Screen header={<ScreenHeader title="Resume" />}>
      {query.isError ? (
        <Banner
          tone="danger"
          message={errorMessage(query.error)}
          actionLabel="Try again"
          onAction={() => void query.refetch()}
        />
      ) : null}
      <Card style={styles.card}>
        <AppText size={14} color={colors.textSecondary}>
          Your resume is stored privately and attached to every email as a PDF file, not as a link.
          A template can use its own resume instead.
        </AppText>
        {query.isPending ? (
          <SkeletonBlock width={220} height={16} />
        ) : resume ? (
          <>
            <PdfFileCard
              fileName={resume.fileName}
              bytes={resume.bytes}
              status={
                <AppText size={12} color={colors.textMuted}>
                  Uploaded {formatDateTimeIST(resume.uploadedAt)}
                </AppText>
              }
            />
            <View style={styles.row}>
              <Button
                label="Replace"
                variant="secondary"
                size="small"
                loading={upload.isPending}
                disabled={offline || remove.isPending}
                onPress={() => void choose()}
              />
              <Button
                label="Remove"
                variant="danger-text"
                size="small"
                loading={remove.isPending}
                disabled={offline || upload.isPending}
                onPress={confirmRemove}
              />
            </View>
          </>
        ) : (
          <Button
            label="Upload resume PDF"
            icon="file"
            loading={upload.isPending}
            disabled={offline}
            onPress={() => void choose()}
          />
        )}
        <AppText size={12} color={colors.textMuted}>
          PDF only, up to 5 MB. It is checked for safety when you upload.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 14 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
});
