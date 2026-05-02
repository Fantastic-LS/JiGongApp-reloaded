import { Redirect } from "expo-router";
import { useState } from "react";

import { useAuthSession } from "@/features/auth/AuthSessionContext";

import { AuthScreenLayout, PasswordField } from "./AuthScreenLayout";

export function ChangePasswordScreen() {
  const auth = useAuthSession();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (auth.status === "anonymous" || done) {
    return <Redirect href="/auth/password-login" />;
  }

  async function submit() {
    setLoading(true);
    setErrorMessage(null);

    try {
      await auth.changePassword({ currentPassword, newPassword });
      setDone(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "密码修改失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      actionLabel="修改密码并重新登录"
      errorMessage={errorMessage}
      loading={loading}
      onSubmit={() => void submit()}
      subtitle="修改成功后，当前设备和其他设备都会清除旧会话并回到登录页。"
      title="修改密码"
    >
      <PasswordField
        label="当前密码"
        onChangeText={setCurrentPassword}
        placeholder="输入当前密码"
        showPassword={showCurrentPassword}
        toggleShowPassword={() => setShowCurrentPassword((value) => !value)}
        value={currentPassword}
      />
      <PasswordField
        label="新密码"
        onChangeText={setNewPassword}
        placeholder="至少 8 位"
        showPassword={showNewPassword}
        toggleShowPassword={() => setShowNewPassword((value) => !value)}
        value={newPassword}
      />
    </AuthScreenLayout>
  );
}
