import { Redirect } from "expo-router";
import { useState } from "react";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { FormField } from "@/shared/ui";

import { AuthScreenLayout, PasswordField } from "./AuthScreenLayout";

export function ResetPasswordScreen() {
  const auth = useAuthSession();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (done) {
    return <Redirect href="/auth/password-login" />;
  }

  async function submit() {
    setLoading(true);
    setErrorMessage(null);

    try {
      await auth.resetPassword({ phone, code, newPassword });
      setDone(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "密码重设失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      actionLabel="重设密码"
      errorMessage={errorMessage}
      loading={loading}
      onSubmit={() => void submit()}
      subtitle="重设密码会让该账号旧会话失效，需要重新登录。"
      title="重设密码"
    >
      <FormField
        keyboardType="phone-pad"
        label="手机号"
        onChangeText={setPhone}
        placeholder="13800138000"
        value={phone}
      />
      <FormField
        keyboardType="number-pad"
        label="验证码"
        onChangeText={setCode}
        placeholder="6 位数字"
        value={code}
      />
      <PasswordField
        label="新密码"
        onChangeText={setNewPassword}
        placeholder="至少 8 位"
        showPassword={showPassword}
        toggleShowPassword={() => setShowPassword((value) => !value)}
        value={newPassword}
      />
    </AuthScreenLayout>
  );
}
