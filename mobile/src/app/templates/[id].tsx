import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { FormTextField } from '@/components/FormTextField';
import { useToast } from '@/components/Toast';
import { errorMessage } from '@/api/errors';
import {
  useDeleteTemplate,
  useDesignations,
  useSaveTemplate,
  useSendTestMail,
  useTemplate,
} from '@/api/hooks';
import type { Template } from '@/api/schemas';
import { setServerFieldError } from '@/lib/formErrors';
import { useIsOffline } from '@/lib/netinfo';
import { colors, controls, radius } from '@/theme/tokens';
import {
  LIMITS,
  pickedPdf,
  templateSchema,
  type TemplateForm,
  type TemplateFormInput,
} from '@/validation/forms';

const TOKEN = '{{company}}';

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
  const { control, handleSubmit, setValue, setError, reset, formState } = useForm<
    TemplateFormInput,
    unknown,
    TemplateForm
  >({
    resolver: zodResolver(templateSchema()),
    defaultValues: {
      designationId: template?.designationId ?? initialDesignationId,
      subject: template?.subject ?? '',
      body: template?.body ?? '',
      resume: null,
    },
    mode: 'onTouched',
  });
  const [subject, body, picked] = useWatch({ control, name: ['subject', 'body', 'resume'] });
  const [selection, setSelection] = useState({ start: body.length, end: body.length });

  const options = useMemo(
    () =>
      (designations.data ?? [])
        .filter((d) => !d.hasTemplate || d.id === template?.designationId)
        .map((d) => ({ value: d.id, label: d.name })),
    [designations.data, template?.designationId],
  );

  const dirty = isNew || formState.isDirty;

  const insertToken = () => {
    const next = body.slice(0, selection.start) + TOKEN + body.slice(selection.end);
    if (next.length > LIMITS.body) return;
    setValue('body', next, { shouldDirty: true, shouldValidate: formState.touchedFields.body });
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
      setError('resume', { type: 'type', message: 'Choose a PDF file.' });
      return;
    }
    const file = pickedPdf.safeParse({ uri: asset.uri, name: asset.name, size: asset.size ?? 0 });
    if (!file.success) {
      setError('resume', { type: 'size', message: file.error.issues[0]?.message });
      return;
    }
    setValue('resume', file.data, { shouldDirty: true, shouldValidate: true });
  };

  const onSave = handleSubmit((v) =>
    save.mutate(
      {
        id: template?.id ?? null,
        input: isNew
          ? { ...v, resume: v.resume ?? undefined }
          : {
              // Only what changed is sent.
              designationId:
                v.designationId !== template.designationId ? v.designationId : undefined,
              subject: v.subject !== template.subject ? v.subject : undefined,
              body: v.body !== template.body ? v.body : undefined,
              resume: v.resume ?? undefined,
            },
      },
      {
        onSuccess: (saved) => {
          toast.success(isNew ? 'Template created' : 'Template saved');
          // The saved values become the new starting point.
          reset({ ...v, resume: null });
          if (isNew) router.replace({ pathname: '/templates/[id]', params: { id: saved.id } });
        },
        onError: (err) => {
          const onField = setServerFieldError(err, setError, {
            RESUME_INVALID: 'resume',
            RESUME_REQUIRED: 'resume',
            TEMPLATE_EXISTS: 'designationId',
          });
          if (!onField) toast.error(errorMessage(err));
        },
      },
    ),
  );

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

  const resumeName = picked?.name ?? template?.resume?.fileName;
  const resumeBytes = picked?.size ?? template?.resume?.bytes ?? 0;

  return (
    <Screen
      header={
        <ScreenHeader
          title={isNew ? 'New template' : 'Edit template'}
          right={
            <Button
              label="Save"
              size="small"
              onPress={() => void onSave()}
              loading={save.isPending}
              disabled={!dirty || offline}
              accessibilityHint={offline ? "You're offline" : undefined}
            />
          }
        />
      }
    >
      <Controller
        control={control}
        name="designationId"
        render={({ field, fieldState }) => (
          <Select
            label="Designation"
            placeholder={designations.isPending ? 'Loading…' : 'Choose a designation'}
            value={field.value}
            options={options}
            onChange={field.onChange}
            error={fieldState.error?.message}
            height={controls.formInputHeight}
            sheetTitle="Designations without a template"
            empty={
              <AppText size={14} color={colors.textSecondary}>
                Every designation already has a template. Add one in Designations.
              </AppText>
            }
          />
        )}
      />

      <FormTextField
        control={control}
        name="subject"
        label="Subject"
        placeholder="Application for Full Stack Developer at {{company}}"
        maxLength={LIMITS.subject}
        height={controls.formInputHeight}
        counter={`${subject.length}/${LIMITS.subject}`}
      />

      <View style={styles.bodyBlock}>
        <FormTextField
          control={control}
          name="body"
          label="Body"
          selection={selection}
          onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
          placeholder={'Dear {{company}} team,\n\n…'}
          multiline
          maxLength={LIMITS.body}
          scrollEnabled={false}
          counter={`${body.length} / ${LIMITS.body}`}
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
          Resume (optional)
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
        {formState.errors.resume ? (
          <AppText size={12} color={colors.dangerText} accessibilityLiveRegion="polite">
            {formState.errors.resume.message}
          </AppText>
        ) : null}
        <AppText size={12} color={colors.textMuted}>
          Leave empty to attach the resume from Settings → Resume. PDF only, up to 5 MB.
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
