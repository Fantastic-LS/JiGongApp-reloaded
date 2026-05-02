import { Redirect } from "expo-router";
import { useState } from "react";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { FormField } from "@/shared/ui";

import { AuthScreenLayout, InlineActionButton } from "./AuthScreenLayout";

export function CodeLoginScreen() {
  const auth = useAuthSession();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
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
      await auth.sendVerificationCode({ phone, purpose: "LOGIN" });
      setSuccessMessage("验证码已发送，请查看短信并在过期前完成登录。");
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
      await auth.loginByCode({ phone, code });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "登录失败，请稍后再试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      actionLabel="验证码登录"
      errorMessage={errorMessage}
      loading={loading}
      onSubmit={() => void submit()}
      successMessage={successMessage}
      subtitle="验证码会过期并受到发送频控。移动端不会保存验证码。"
      title="验证码登录"
    >
      <FormField
        keyboardType="phone-pad"
        label="手机号"
        onChangeText={setPhone}
        placeholder="13800138000"
        value={phone}
      />
      <FormField
        helperText="先填写手机号并点击下方链接发送验证码。"
        keyboardType="number-pad"
        label="验证码"
        onChangeText={setCode}
        placeholder="6 位数字"
        value={code}
      />
      <InlineActionButton disabled={loading} label="发送验证码" onPress={() => void sendCode()} />
    </AuthScreenLayout>
  );
}
