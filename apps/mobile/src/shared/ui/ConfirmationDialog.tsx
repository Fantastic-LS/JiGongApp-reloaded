import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/shared/constants/theme";

type ConfirmationDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmationDialog({
  cancelLabel = "取消",
  confirmLabel = "确认",
  message,
  onCancel,
  onConfirm,
  title,
  visible
}: ConfirmationDialogProps) {
  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.dialog}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onCancel} style={styles.secondary}>
              <Text style={styles.secondaryText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onConfirm} style={styles.primary}>
              <Text style={styles.primaryText}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "flex-end"
  },
  dialog: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    gap: spacing.md,
    padding: spacing.lg,
    width: "100%"
  },
  message: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22
  },
  overlay: {
    alignItems: "center",
    backgroundColor: "rgba(31, 42, 36, 0.48)",
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg
  },
  primary: {
    backgroundColor: colors.accent,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  primaryText: {
    color: colors.white,
    fontWeight: "900"
  },
  secondary: {
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  secondaryText: {
    color: colors.text,
    fontWeight: "800"
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "900"
  }
});
