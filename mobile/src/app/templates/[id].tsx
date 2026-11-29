import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { PdfFileCard } from '@/components/PdfFileCard';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Select } from '@/components/Select';
import { SkeletonList } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/Toast';
import { errorMessage } from '@/api/errors';
import {
  useDeleteTemplate,
  useDesignations,
  useSaveTemplate,
  useSendTestMail,
  useTemplate,
  type PickedPdf,
} from '@/api/hooks';
import type { Template } from '@/api/schemas';
import { useIsOffline } from '@/lib/netinfo';
import { colors, controls, radius } from '@/theme/tokens';

const TOKEN = '{{company}}';
const MAX_PDF_BYTES = 5 * 1024 * 1024;

function param(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default function TemplateEditorScreen() {
  const params = useLocalSearchParams<{ id: string; designationId?: string }>();
  const rawId = param(params.id) ?? 'new';
  const id = rawId === 'new' ? null : rawId;
  const existing = useTemplate(id);

  if (id !== null && !existing.data) {
    return (
      <Screen header={<ScreenHeader title="Edit template" />}>
        {existing.isError ? (
          <Banner
            tone="danger"
            message={errorMessage(existing.error)}
            actionLabel="Try again"
            onAction={() => void existing.refetch()}
          />
        ) : (
          <Card>
            <SkeletonList rows={4} />
          </Card>
        )}
      </Screen>
    );
  }
  // Keyed so the form state starts from the loaded template.
  return (
    <Editor
      key={existing.data?.id ?? 'new'}
      template={existing.data ?? null}
      initialDesignationId={param(params.designationId) ?? null}
    />
  );
}

function Editor({
  template,
  initialDesignationId,
}: {
  template: Template | null;
  initialDesignationId: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const offline = useIsOffline();
  const designations = useDesignations();
  const save = useSaveTemplate();
  const remove = useDeleteTemplate();
  const testMail = useSendTestMail();

  const isNew = template === null;
  const [designationId, setDesignationId] = useState<string | null>(
    template?.designationId ?? initialDesignationId,
  );
  const [subject, setSubject] = useState(template?.subject ?? '');
  const [body, setBody] = useState(template?.body ?? '');
  const [selection, setSelection] = useState({ start: body.length, end: body.length });
  const [picked, setPicked] = useState<PickedPdf | null>(null);

  const options = useMemo(
    () =>
      (designations.data ?? [])
        .filter((d) => !d.hasTemplate || d.id === template?.designationId)
        .map((d) => ({ value: d.id, label: d.name })),
    [designations.data, template?.designationId],
  );

  const dirty =
    isNew ||
    picked !== null ||
    subject !== template.subject ||
    body !== template.body ||
    designationId !== template.designationId;
  const valid =
    designationId !== null &&
    subject.trim().length > 0 &&
    subject.trim().length <= 200 &&
    body.length > 0 &&
    body.length <= 5000 &&
    (!isNew || picked !== null);

  const insertToken = () => {
    const next = body.slice(0, selection.start) + TOKEN + body.slice(selection.end);
    if (next.length > 5000) return;
    setBody(next);
    const cursor = selection.start + TOKEN.length;
    setSelection({ start: cursor, end: cursor });
  };

  const pickPdf = async () => {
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
    if ((asset.size ?? 0) > MAX_PDF_BYTES) {
      toast.error('The resume must be 5 MB or smaller.');
      return;
    }
    setPicked({ uri: asset.uri, name: asset.name, size: asset.size ?? 0 });
  };

  const onSave = () => {
    if (!designationId) return;
    save.mutate(
      {
        id: template?.id ?? null,
        input: isNew
          ? { designationId, subject: subject.trim(), body, resume: picked ?? undefined }
          : {
              designationId: designationId !== template.designationId ? designationId : undefined,
              subject: subject !== template.subject ? subject.trim() : undefined,
              body: body !== template.body ? body : undefined,
              resume: picked ?? undefined,
            },
      },
      {
        onSuccess: (saved) => {
          toast.success(isNew ? 'Template created' : 'Template saved');
          setPicked(null);
          if (isNew) router.replace({ pathname: '/templates/[id]', params: { id: saved.id } });
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  };

  const onDelete = () => {
    if (!template) return;
    Alert.alert(
      'Delete this template?',
      'Its resume file is deleted too. Past emails in the report are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            remove.mutate(template.id, {
              onSuccess: () => {
                toast.success('Template deleted');
                router.back();
              },
              onError: (err) => toast.error(errorMessage(err)),
            }),
        },
      ],
    );
  };

  const onTestMail = () => {
    if (!template) return;
    testMail.mutate(template.id, {
      onSuccess: () => toast.success('Test mail queued — check your Gmail inbox'),
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  const resumeName = picked?.name ?? template?.resume.fileName;
  const resumeBytes = picked?.size ?? template?.resume.bytes ?? 0;

  return (
    <Screen
      header={
        <ScreenHeader
          title={isNew ? 'New template' : 'Edit template'}
          right={
            <Button
              label="Save"
              size="small"
              onPress={onSave}
              loading={save.isPending}
              disabled={!valid || !dirty || offline}
              accessibilityHint={offline ? "You're offline" : undefined}
            />
          }
        />
      }
    >
      <Select
        label="Designation"
        placeholder={designations.isPending ? 'Loading…' : 'Choose a designation'}
        value={designationId}
        options={options}
        onChange={setDesignationId}
        height={controls.formInputHeight}
        sheetTitle="Designations without a template"
        empty={
          <AppText size={14} color={colors.textSecondary}>
            Every designation already has a template. Add one in Designations.
          </AppText>
        }
      />

      <TextField
        label="Subject"
        value={subject}
        onChangeText={setSubject}
        placeholder="Application for Full Stack Developer at {{company}}"
        maxLength={200}
        height={controls.formInputHeight}
        counter={`${subject.length}/200`}
      />

      <View style={styles.bodyBlock}>
        <TextField
          label="Body"
          value={body}
          onChangeText={setBody}
          selection={selection}
          onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
          placeholder={'Dear {{company}} team,\n\n…'}
          multiline
          maxLength={5000}
          scrollEnabled={false}
          counter={`${body.length} / 5000`}
          hint="Plain text. {{company}} is replaced with the company name."
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Insert the company token at the cursor"
          onPress={insertToken}
          style={({ pressed }) => [styles.chip, pressed ? styles.chipPressed : null]}
        >
          <Icon name="plus" size={14} color={colors.primary} />
          <AppText weight="semibold" size={13} color={colors.primary}>
            {TOKEN}
          </AppText>
        </Pressable>
      </View>

      <View style={styles.resume}>
        <AppText weight="semibold" size={13} color={colors.label}>
          Resume
        </AppText>
        {resumeName ? (
          <PdfFileCard
            fileName={resumeName}
            bytes={resumeBytes}
            status={
              picked ? (
                <AppText size={12} weight="medium" color={colors.textMuted}>
                  Checked for safety when you save
                </AppText>
              ) : (
                <View style={styles.passed}>
                  <Icon name="check" size={12} color={colors.successText} />
                  <AppText size={12} weight="medium" color={colors.successText}>
                    Safety check passed
                  </AppText>
                </View>
              )
            }
            right={
              <Button
                label="Replace"
                size="small"
                variant="secondary"
                onPress={() => void pickPdf()}
              />
            }
          />
        ) : (
          <Button
            label="Choose PDF"
            variant="secondary"
            icon="file"
            onPress={() => void pickPdf()}
          />
        )}
        <AppText size={12} color={colors.textMuted}>
          PDF only, up to 5 MB. Replacing deletes the old file.
        </AppText>
      </View>

      {template ? (
        <View style={styles.bottom}>
          <Button
            label="Send test mail to myself"
            variant="secondary"
            icon="paper-plane"
            onPress={onTestMail}
            loading={testMail.isPending}
            disabled={offline || dirty}
            accessibilityHint={
              dirty ? 'Save your changes first' : 'Sends this template to your own Gmail'
            }
          />
          <Button
            label="Delete template"
            variant="danger-text"
            onPress={onDelete}
            loading={remove.isPending}
            disabled={offline}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bodyBlock: { gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primaryTintBorder,
    backgroundColor: colors.primaryTintBg,
  },
  chipPressed: { backgroundColor: colors.primaryTintBorder },
  resume: { gap: 8 },
  passed: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bottom: { gap: 8, marginTop: 8 },
});
