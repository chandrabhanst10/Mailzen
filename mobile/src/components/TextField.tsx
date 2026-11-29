import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors, controls, fonts, radius } from '@/theme/tokens';

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string | null;
  hint?: string;
  height?: number;
  secureToggle?: boolean;
  right?: ReactNode;
  left?: ReactNode;
  hideLabel?: boolean;
  counter?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function TextField({
  label,
  error,
  hint,
  height = controls.inputHeight,
  secureToggle = false,
  right,
  left,
  hideLabel = false,
  counter,
  multiline,
  ref,
  onFocus,
  onBlur,
  ...input
}: TextFieldProps) {
  const [hidden, setHidden] = useState(true);
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.dangerBorder : focused ? colors.primary : colors.inputBorder;
  return (
    <View style={styles.wrap}>
      {hideLabel ? null : (
        <View style={styles.labelRow}>
          <AppText weight="semibold" size={13} color={colors.label}>
            {label}
          </AppText>
          {counter ? (
            <AppText size={12} color={colors.textMuted}>
              {counter}
            </AppText>
          ) : null}
        </View>
      )}
      <View
        style={[
          styles.box,
          { borderColor, minHeight: height },
          multiline ? styles.multiline : null,
        ]}
      >
        {left}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.placeholder}
          style={[styles.input, multiline ? styles.inputMultiline : null]}
          secureTextEntry={secureToggle ? hidden : input.secureTextEntry}
          multiline={multiline}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
        />
        {secureToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            style={styles.eye}
          >
            <Icon name={hidden ? 'eye' : 'eye-off'} size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
        {right}
      </View>
      {error ? (
        <AppText size={12} color={colors.dangerText} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText size={12} color={colors.textMuted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    gap: 8,
  },
  multiline: { alignItems: 'flex-start', paddingVertical: 12 },
  input: {
    flex: 1,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.text,
  },
  inputMultiline: { minHeight: 144, textAlignVertical: 'top', lineHeight: 21, fontSize: 15 },
  eye: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
});
