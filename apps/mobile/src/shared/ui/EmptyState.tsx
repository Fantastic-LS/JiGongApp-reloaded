import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/shared/constants/theme";

type EmptyStateProps = {
  title: string;
  message: string;
};

export function EmptyState({ message, title }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.mark}>□</Text>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  copy: {
    gap: spacing.xs
  },
  mark: {
    color: colors.accent,
    fontSize: 24,
    fontWeight: "900"
  },
  message: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900"
  }
});
