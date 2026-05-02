import { Stack } from "expo-router";

import { AuthSessionProvider } from "@/features/auth/AuthSessionContext";
import { CompanyAccessProvider } from "@/features/company/CompanyAccessContext";
import { SyncProvider } from "@/features/sync/SyncContext";

export default function RootLayout() {
  return (
    <AuthSessionProvider>
      <CompanyAccessProvider>
        <SyncProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="auth" />
            <Stack.Screen name="invitations" />
            <Stack.Screen name="dashboard" />
            <Stack.Screen name="workers" />
            <Stack.Screen name="work-logs" />
            <Stack.Screen name="summary" />
            <Stack.Screen name="exports" />
            <Stack.Screen name="backup" />
            <Stack.Screen name="settings" />
          </Stack>
        </SyncProvider>
      </CompanyAccessProvider>
    </AuthSessionProvider>
  );
}
