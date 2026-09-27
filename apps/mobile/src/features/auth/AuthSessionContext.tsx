import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren
} from "react";
import type {
  ChangePasswordInput,
  LoginByCodeInput,
  LoginByPasswordInput,
  RegisterWithPasswordInput,
  ResetPasswordInput,
  SendVerificationCodeInput
} from "@worklog/shared";

import { authApi } from "./authApi";
import { isSessionInvalidationError } from "./sessionInvalidation";
import { authTokenStore } from "./tokenStore";
import type { AuthUser, VerificationCodeResponse } from "./types";

type AuthStatus = "checking" | "authenticated" | "anonymous";

type AuthSessionContextValue = {
  status: AuthStatus;
  token: string | null;
  user: AuthUser | null;
  sessionExpiresAt: string | null;
  sendVerificationCode(input: SendVerificationCodeInput): Promise<VerificationCodeResponse>;
  sendPasswordResetCode(phone: string): Promise<VerificationCodeResponse>;
  loginByCode(input: LoginByCodeInput): Promise<void>;
  loginByPassword(input: LoginByPasswordInput): Promise<void>;
  register(input: RegisterWithPasswordInput): Promise<void>;
  resetPassword(input: ResetPasswordInput): Promise<void>;
  changePassword(input: ChangePasswordInput): Promise<void>;
  logout(): Promise<void>;
  refreshCurrentSession(): Promise<void>;
  invalidateSession(): Promise<void>;
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export function AuthSessionProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>("checking");
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);

  const clearSession = useCallback(async () => {
    await authTokenStore.clearToken();
    setToken(null);
    setUser(null);
    setSessionExpiresAt(null);
    setStatus("anonymous");
  }, []);

  const applySession = useCallback(
    async (nextToken: string, nextUser: AuthUser, expiresAt: string) => {
      await authTokenStore.setToken(nextToken);
      setToken(nextToken);
      setUser(nextUser);
      setSessionExpiresAt(expiresAt);
      setStatus("authenticated");
    },
    []
  );

  const refreshCurrentSession = useCallback(async () => {
    const storedToken = await authTokenStore.getToken();

    if (!storedToken) {
      await clearSession();
      return;
    }

    try {
      const current = await authApi.getCurrentSession(storedToken);
      setToken(storedToken);
      setUser(current.user);
      setSessionExpiresAt(current.session.expiresAt);
      setStatus("authenticated");
    } catch {
      await clearSession();
    }
  }, [clearSession]);

  useEffect(() => {
    void refreshCurrentSession();
  }, [refreshCurrentSession]);

  const value = useMemo<AuthSessionContextValue>(
    () => ({
      status,
      token,
      user,
      sessionExpiresAt,
      sendVerificationCode: authApi.sendVerificationCode,
      sendPasswordResetCode: authApi.sendPasswordResetCode,
      async loginByCode(input) {
        const session = await authApi.loginByCode(input);
        await applySession(session.token, session.user, session.expiresAt);
      },
      async loginByPassword(input) {
        const session = await authApi.loginByPassword(input);
        await applySession(session.token, session.user, session.expiresAt);
      },
      async register(input) {
        const session = await authApi.register(input);
        await applySession(session.token, session.user, session.expiresAt);
      },
      async resetPassword(input) {
        await authApi.resetPassword(input);
        await clearSession();
      },
      async changePassword(input) {
        if (!token) {
          await clearSession();
          return;
        }

        await authApi.changePassword(token, input);
        await clearSession();
      },
      async logout() {
        let requestError: unknown = null;

        if (token) {
          try {
            await authApi.logout(token);
          } catch (error) {
            requestError = error;
          }
        }

        await clearSession();

        if (requestError && !isSessionInvalidationError(requestError)) {
          throw requestError;
        }
      },
      refreshCurrentSession,
      invalidateSession: clearSession
    }),
    [
      applySession,
      clearSession,
      refreshCurrentSession,
      sessionExpiresAt,
      status,
      token,
      user
    ]
  );

  return (
    <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionContextValue {
  const value = useContext(AuthSessionContext);

  if (!value) {
    throw new Error("useAuthSession must be used inside AuthSessionProvider");
  }

  return value;
}
