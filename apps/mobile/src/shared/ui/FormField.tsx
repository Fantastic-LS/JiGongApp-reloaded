import { StyleSheet, Text, TextInput, type TextInputProps, View } from "react-native";

import { colors, radii, spacing } from "@/shared/constants/theme";

type FormFieldProps = TextInputProps & {
  label: string;
  helperText?: string;
  errorText?: string;
};

export function FormField({ errorText, helperText, label, style, ...inputProps }: FormFieldProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#9b9285"
        style={[styles.input, errorText ? styles.inputError : null, style]}
        {...inputProps}
      />
      {errorText ? <Text style={styles.error}>{errorText}</Text> : null}
      {!errorText && helperText ? <Text style={styles.helper}>{helperText}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs
  },
  error: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 17
  },
  helper: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17
  },
  input: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md
  },
  inputError: {
    borderColor: colors.danger
  },
  label: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800"
  }
});
