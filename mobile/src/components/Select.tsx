import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReactNode } from 'react';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors, controls, radius } from '@/theme/tokens';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  label: string;
  placeholder: string;
  value: string | null;
  options: SelectOption[];
  onChange: (value: string) => void;
  height?: number;
  sheetTitle?: string;
  empty?: ReactNode;
  disabled?: boolean;
  /** Validation message shown under the field. */
  error?: string | null;
}

/** A field that opens a bottom sheet with the options. */
export function Select({
  label,
  placeholder,
  value,
  options,
  onChange,
  height = controls.inputHeight,
  sheetTitle,
  empty,
  disabled = false,
  error = null,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const selected = options.find((o) => o.value === value);
  return (
    <View style={styles.wrap}>
      <AppText weight="semibold" size={13} color={colors.label}>
        {label}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        accessibilityHint="Opens a list to choose from"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[
          styles.field,
          { minHeight: height, opacity: disabled ? 0.5 : 1 },
          error ? { borderColor: colors.dangerBorder } : null,
        ]}
      >
        <AppText
          size={16}
          color={selected ? colors.text : colors.placeholder}
          style={styles.flex}
          numberOfLines={1}
        >
          {selected?.label ?? placeholder}
        </AppText>
        <Icon name="chevron-down" size={18} color={colors.chevron} />
      </Pressable>
      {error ? (
        <AppText size={12} color={colors.dangerText} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={styles.backdrop}
          accessibilityLabel="Close"
          onPress={() => setOpen(false)}
        />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.handle} />
          <AppText weight="bold" size={17} style={styles.sheetTitle} accessibilityRole="header">
            {sheetTitle ?? label}
          </AppText>
          {options.length === 0 ? (
            <View style={styles.empty}>{empty}</View>
          ) : (
            <ScrollView style={styles.list}>
              {options.map((o, i) => {
                const isSelected = o.value === value;
                return (
                  <Pressable
                    key={o.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.option,
                      i > 0 ? styles.divider : null,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <AppText
                      size={16}
                      weight={isSelected ? 'semibold' : 'regular'}
                      style={styles.flex}
                    >
                      {o.label}
                    </AppText>
                    {isSelected ? <Icon name="check" size={18} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.input,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    paddingVertical: 10,
    gap: 8,
  },
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(16,24,40,0.4)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    maxHeight: '70%',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    marginBottom: 8,
  },
  sheetTitle: { paddingHorizontal: 20, paddingVertical: 8 },
  list: { paddingHorizontal: 8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.bg },
  empty: { padding: 20 },
});
