import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SkeletonList } from '@/components/Skeleton';
import { FormTextField } from '@/components/FormTextField';
import { useToast } from '@/components/Toast';
import { errorMessage } from '@/api/errors';
import {
  useCreateDesignation,
  useDeleteDesignation,
  useDesignations,
  useRenameDesignation,
} from '@/api/hooks';
import type { Designation } from '@/api/schemas';
import { setServerFieldError } from '@/lib/formErrors';
import { useIsOffline } from '@/lib/netinfo';
import { colors, controls } from '@/theme/tokens';
import { designationName, designationSchema, type DesignationForm } from '@/validation/forms';

export default function DesignationsScreen() {
  const toast = useToast();
  const offline = useIsOffline();
  const designations = useDesignations();
  const create = useCreateDesignation();
  const { control, handleSubmit, reset, setError, formState } = useForm<DesignationForm>({
    resolver: zodResolver(designationSchema),
    defaultValues: { name: '' },
    mode: 'onChange',
  });

  const add = handleSubmit((v) =>
    create.mutate(v.name, {
      onSuccess: (d) => {
        toast.success(`Added "${d.name}"`);
        reset();
      },
      onError: (err) => {
        if (!setServerFieldError(err, setError, { DESIGNATION_EXISTS: 'name' })) {
          toast.error(errorMessage(err));
        }
      },
    }),
  );

  return (
    <Screen header={<ScreenHeader title="Designations" />}>
      <View style={styles.addRow}>
        <View style={styles.flex}>
          <FormTextField
            control={control}
            name="name"
            label="Add a designation"
            placeholder="e.g. Full Stack Developer"
            autoCapitalize="words"
            maxLength={80}
            returnKeyType="done"
            onSubmitEditing={() => {
              if (!offline) void add();
            }}
            height={controls.formInputHeight}
          />
        </View>
        <Button
          label="Add"
          size="small"
          icon="plus"
          onPress={() => void add()}
          loading={create.isPending}
          disabled={!formState.isValid || offline}
          style={styles.addButton}
        />
      </View>

      {designations.isError ? (
        <Banner
          tone="danger"
          message={errorMessage(designations.error)}
          actionLabel="Try again"
          onAction={() => void designations.refetch()}
        />
      ) : null}

      <Card>
        {designations.isPending ? <SkeletonList rows={3} /> : null}
        {designations.data?.length === 0 ? (
          <View style={styles.empty}>
            <AppText weight="semibold" size={15}>
              No designations yet
            </AppText>
            <AppText size={14} color={colors.textSecondary}>
              Add the roles you apply for, then create a template for each.
            </AppText>
          </View>
        ) : null}
        {designations.data?.map((d, i) => (
          <DesignationRow key={d.id} designation={d} divider={i > 0} />
        ))}
      </Card>

      <View style={styles.note}>
        <Icon name="info" size={16} color={colors.textMuted} />
        <AppText size={13} color={colors.textMuted} style={styles.flex}>
          {
            "A designation with a template can't be deleted. Delete its template first. Only designations with a template appear on the Send screen."
          }
        </AppText>
      </View>
    </Screen>
  );
}

function DesignationRow({ designation, divider }: { designation: Designation; divider: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const offline = useIsOffline();
  const rename = useRenameDesignation();
  const remove = useDeleteDesignation();
  const blocked = designation.hasTemplate;

  const onRename = () =>
    Alert.prompt(
      'Rename designation',
      'Past emails keep the old name in the report.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: (value?: string) => {
            const parsed = designationName.safeParse(value ?? '');
            if (!parsed.success) {
              toast.error(parsed.error.issues[0]?.message ?? 'Check the name.');
              return;
            }
            const next = parsed.data;
            if (next === designation.name) return;
            rename.mutate(
              { id: designation.id, name: next },
              {
                onSuccess: () => toast.success('Designation renamed'),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
          },
        },
      ],
      'plain-text',
      designation.name,
    );

  const onDelete = () =>
    Alert.alert(`Delete "${designation.name}"?`, 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(designation.id, {
            onSuccess: () => toast.success('Designation deleted'),
            onError: (err) => toast.error(errorMessage(err)),
          }),
      },
    ]);

  return (
    <View style={[styles.row, divider ? styles.divider : null]}>
      <View style={styles.flex}>
        <AppText weight="semibold" size={15}>
          {designation.name}
        </AppText>
        {designation.hasTemplate ? (
          <AppText size={13} color={colors.successText}>
            Template ready
          </AppText>
        ) : (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`No template. Create one for ${designation.name}`}
            hitSlop={8}
            onPress={() =>
              router.push({
                pathname: '/templates/[id]',
                params: { id: 'new', designationId: designation.id },
              })
            }
          >
            <AppText size={13} color={colors.textSecondary}>
              {'No template · '}
              <AppText size={13} weight="semibold" color={colors.primary}>
                Create one
              </AppText>
            </AppText>
          </Pressable>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Rename ${designation.name}`}
        disabled={offline}
        onPress={onRename}
        style={styles.iconButton}
      >
        <Icon name="pencil" size={18} color={colors.textSecondary} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          blocked
            ? `Delete ${designation.name}, unavailable: it has a template. Delete its template first.`
            : `Delete ${designation.name}`
        }
        accessibilityState={{ disabled: blocked || offline }}
        disabled={blocked || offline}
        onPress={onDelete}
        style={[styles.iconButton, blocked ? styles.disabled : null]}
      >
        <Icon name="trash" size={18} color={colors.dangerText} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  addButton: { minHeight: controls.formInputHeight },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 10,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  empty: { padding: 16, gap: 4 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
});
