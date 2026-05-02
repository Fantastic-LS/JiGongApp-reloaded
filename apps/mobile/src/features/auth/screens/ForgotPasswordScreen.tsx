import { Link } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { colors } from "@/shared/constants/theme";
import { FormField } from "@/shared/ui";

import { AuthScreenLayout } from "./AuthScreenLayout";

export function ForgotPasswordScreen() {
  const auth = useAuthSession();
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await auth.sendPasswordResetCode(phone);
      setSent(true);
      setSuccessMessage("重置验证码已发送，请前往重设密码。");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "验证码发送失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      actionLabel="发送重置验证码"
      errorMessage={errorMessage}
      loading={loading}
      onSubmit={() => void submit()}
      successMessage={successMessage}
      subtitle="验证码用于重设密码，不会在客户端持久保存。"
      title="找回密码"
    >
      <FormField
        keyboardType="phone-pad"
        label="手机号"
        onChangeText={setPhone}
        placeholder="13800138000"
        value={phone}
      />
      {sent ? (
        <Link href="/auth/reset-password" style={styles.link}>
          验证码已发送，前往重设密码
        </Link>
      ) : null}
    </AuthScreenLayout>
  );
}

const styles = StyleSheet.create({
  link: {
    color: colors.accent,
    fontWeight: "900"
  }
});
