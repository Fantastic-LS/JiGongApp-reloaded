import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/shared/constants/theme";

type ErrorStateProps = {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function ErrorState({ actionLabel, message, onAction, title }: ErrorStateProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>需要处理</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {actionLabel ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.action}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  action: {
    alignSelf: "flex-start",
    backgroundColor: colors.danger,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  actionText: {
    color: colors.white,
    fontWeight: "800"
  },
  container: {
    backgroundColor: "#fff4f2",
    borderColor: "#f0b8ad",
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg
  },
  label: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase"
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
