import { Redirect } from "expo-router";
import { useState } from "react";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { FormField } from "@/shared/ui";

import { AuthScreenLayout, PasswordField } from "./AuthScreenLayout";

export function PasswordLoginScreen() {
  const auth = useAuthSession();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (auth.status === "authenticated") {
    return <Redirect href="/dashboard" />;
  }

  async function submit() {
    setLoading(true);
    setErrorMessage(null);

    try {
      await auth.loginByPassword({ phone, password });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "登录失败，请稍后再试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      actionLabel="密码登录"
      errorMessage={errorMessage}
      loading={loading}
      onSubmit={() => void submit()}
      subtitle="使用手机号和密码登录。错误提示保持清晰但不暴露敏感账号信息。"
      title="密码登录"
    >
      <FormField
        keyboardType="phone-pad"
        label="手机号"
        onChangeText={setPhone}
        placeholder="13800138000"
        value={phone}
      />
      <PasswordField
        label="密码"
        onChangeText={setPassword}
        placeholder="至少 8 位"
        showPassword={showPassword}
        toggleShowPassword={() => setShowPassword((value) => !value)}
        value={password}
      />
    </AuthScreenLayout>
  );
}
