import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/shared/constants/theme";
import { ErrorState, FormField, LoadingState, PageContainer } from "@/shared/ui";

export function AuthScreenLayout({
  actionLabel,
  children,
  errorMessage,
  loading,
  onSubmit,
  successMessage,
  subtitle,
  title
}: {
  actionLabel: string;
  children: React.ReactNode;
  errorMessage?: string | null;
  loading: boolean;
  onSubmit: () => void;
  successMessage?: string | null;
  subtitle: string;
  title: string;
}) {
  return (
    <PageContainer eyebrow="Account" subtitle={subtitle} title={title}>
      <View style={styles.card}>
        {children}
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={onSubmit}
          style={[styles.primaryAction, loading ? styles.disabledAction : null]}
        >
          <Text style={styles.primaryText}>{actionLabel}</Text>
        </Pressable>
      </View>
      {loading ? <LoadingState message="正在提交账号请求，请稍候。" /> : null}
      {errorMessage ? (
        <ErrorState message={errorMessage} title="账号请求未完成" />
      ) : null}
      {successMessage ? (
        <View style={styles.successCard}>
          <Text style={styles.successText}>{successMessage}</Text>
        </View>
      ) : null}
      <AuthLinks />
    </PageContainer>
  );
}

export function PasswordField({
  label,
  onChangeText,
  placeholder,
  showPassword,
  toggleShowPassword,
  value
}: {
  label: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  showPassword: boolean;
  toggleShowPassword: () => void;
  value: string;
}) {
  return (
    <View style={styles.passwordBlock}>
      <FormField
        label={label}
        onChangeText={onChangeText}
        placeholder={placeholder}
        secureTextEntry={!showPassword}
        value={value}
      />
      <Pressable
        accessibilityRole="button"
        onPress={toggleShowPassword}
        style={styles.secondaryAction}
      >
        <Text style={styles.secondaryText}>{showPassword ? "隐藏密码" : "显示密码"}</Text>
      </Pressable>
    </View>
  );
}

export function InlineActionButton({
  disabled,
  label,
  onPress
}: {
  disabled?: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.secondaryAction, disabled ? styles.disabledAction : null]}
    >
      <Text style={styles.secondaryText}>{label}</Text>
    </Pressable>
  );
}

function AuthLinks() {
  return (
    <View style={styles.links}>
      <Link href="/auth/password-login" style={styles.link}>
        密码登录
      </Link>
      <Link href="/auth/code-login" style={styles.link}>
        验证码登录
      </Link>
      <Link href="/auth/register" style={styles.link}>
        注册
      </Link>
      <Link href="/auth/forgot-password" style={styles.link}>
        找回密码
      </Link>
      <Link href="/auth/change-password" style={styles.link}>
        修改密码
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  disabledAction: {
    opacity: 0.56
  },
  link: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "800"
  },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md
  },
  passwordBlock: {
    gap: spacing.sm
  },
  primaryAction: {
    alignItems: "center",
    backgroundColor: colors.cardStrong,
    borderRadius: radii.md,
    padding: spacing.md
  },
  primaryText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "900"
  },
  secondaryAction: {
    alignSelf: "flex-start",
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
  successCard: {
    backgroundColor: "#edf8f1",
    borderColor: "#b7dfc3",
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md
  },
  successText: {
    color: colors.success,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20
  }
});
