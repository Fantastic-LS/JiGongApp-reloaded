import { Redirect } from "expo-router";
import { useState } from "react";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { FormField } from "@/shared/ui";

import { AuthScreenLayout, InlineActionButton, PasswordField } from "./AuthScreenLayout";

export function RegisterScreen() {
  const auth = useAuthSession();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (auth.status === "authenticated") {
    return <Redirect href="/dashboard" />;
  }

  async function sendCode() {
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await auth.sendVerificationCode({ phone, purpose: "REGISTER" });
      setSuccessMessage("注册验证码已发送，请查看短信并继续填写。");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "验证码发送失败");
    } finally {
      setLoading(false);
    }
  }

  async function submit() {
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await auth.register({ phone, code, password });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "注册失败，请稍后再试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      actionLabel="注册并登录"
      errorMessage={errorMessage}
      loading={loading}
      onSubmit={() => void submit()}
      successMessage={successMessage}
      subtitle="注册需要手机号验证码和密码。密码只提交给 API，不在移动端持久保存。"
      title="注册账号"
    >
      <FormField
        keyboardType="phone-pad"
        label="手机号"
        onChangeText={setPhone}
        placeholder="13800138000"
        value={phone}
      />
      <FormField
        helperText="填写手机号后点击下方按钮发送注册验证码。"
        keyboardType="number-pad"
        label="验证码"
        onChangeText={setCode}
        placeholder="6 位数字"
        value={code}
      />
      <InlineActionButton
        disabled={loading}
        label="发送注册验证码"
        onPress={() => void sendCode()}
      />
      <PasswordField
        label="设置密码"
        onChangeText={setPassword}
        placeholder="至少 8 位"
        showPassword={showPassword}
        toggleShowPassword={() => setShowPassword((value) => !value)}
        value={password}
      />
    </AuthScreenLayout>
  );
}
