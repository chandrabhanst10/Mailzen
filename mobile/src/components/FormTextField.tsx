import type { ComponentProps } from 'react';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { TextField } from './TextField';

type TextFieldProps = ComponentProps<typeof TextField>;

interface FormTextFieldProps<T extends FieldValues> extends Omit<
  TextFieldProps,
  'value' | 'onChangeText' | 'error' | 'ref'
> {
  control: Control<T>;
  name: FieldPath<T>;
  /** Optional input filter, e.g. digits only. */
  transform?: (text: string) => string;
}

/** A TextField bound to react-hook-form: value, change, blur, focus and error come from the form. */
export function FormTextField<T extends FieldValues>({
  control,
  name,
  transform,
  onBlur,
  ...props
}: FormTextFieldProps<T>) {
  const {
    field: { value, onChange, onBlur: markTouched, ref },
    fieldState,
  } = useController({ control, name });
  return (
    <TextField
      {...props}
      ref={ref}
      value={typeof value === 'string' ? value : ''}
      onChangeText={(text) => onChange(transform ? transform(text) : text)}
      onBlur={(e) => {
        markTouched();
        onBlur?.(e);
      }}
      error={fieldState.error?.message ?? null}
    />
  );
}
