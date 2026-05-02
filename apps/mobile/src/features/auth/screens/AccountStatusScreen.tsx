import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { colors, radii, spacing } from "@/shared/constants/theme";
import { EmptyState, PageContainer } from "@/shared/ui";

export function AccountStatusScreen() {
  const auth = useAuthSession();

  return (
    <PageContainer
      eyebrow="Account"
      subtitle="查看当前登录状态、会话版本和安全操作入口。"
      title="账号状态"
    >
      {auth.user ? (
        <View style={styles.card}>
          <Text style={styles.label}>当前账号</Text>
          <Text style={styles.title}>{auth.user.phone}</Text>
          <Text style={styles.meta}>用户 ID：{auth.user.id}</Text>
          <Text style={styles.meta}>会话版本：{auth.user.sessionVersion}</Text>
          <Text style={styles.meta}>过期时间：{auth.sessionExpiresAt ?? "未知"}</Text>
          <Link href="/auth/change-password" style={styles.link}>
            修改密码
          </Link>
          <Pressable
            accessibilityRole="button"
            onPress={() => void auth.logout()}
            style={styles.logout}
          >
            <Text style={styles.logoutText}>退出登录</Text>
          </Pressable>
        </View>
      ) : (
        <EmptyState message="当前设备没有有效登录状态。" title="未登录" />
      )}
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg
  },
  label: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase"
  },
  link: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "900",
    marginTop: spacing.sm
  },
  logout: {
    alignItems: "center",
    backgroundColor: colors.danger,
    borderRadius: radii.md,
    marginTop: spacing.sm,
    padding: spacing.md
  },
  logoutText: {
    color: colors.white,
    fontWeight: "900"
  },
  meta: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900"
  }
});
