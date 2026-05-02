import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/shared/constants/theme";

type LoadingStateProps = {
  title?: string;
  message?: string;
};

export function LoadingState({
  message = "正在读取本地数据和同步状态。",
  title = "加载中"
}: LoadingStateProps) {
  return (
    <View style={styles.container}>
      <ActivityIndicator color={colors.accent} />
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.lg
  },
  copy: {
    flex: 1,
    gap: spacing.xs
  },
  message: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  title: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800"
  }
});
