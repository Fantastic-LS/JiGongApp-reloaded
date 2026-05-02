import type {
  ChangePasswordInput,
  LoginByCodeInput,
  LoginByPasswordInput,
  RegisterWithPasswordInput,
  ResetPasswordInput,
  SendVerificationCodeInput
} from "@worklog/shared";

import type {
  AuthApiError,
  AuthSessionResponse,
  CurrentSessionResponse,
  VerificationCodeResponse
} from "./types";

const apiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:3000";

export class MobileAuthError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

async function requestJson<TResponse>(
  path: string,
  options: RequestInit = {}
): Promise<TResponse> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...options.headers
    }
  });
  const body = (await response.json()) as TResponse | AuthApiError;

  if (!response.ok) {
    const errorBody = body as AuthApiError;
    throw new MobileAuthError(
      errorBody.code ?? "REQUEST_FAILED",
      errorBody.message ?? "请求失败，请稍后再试"
    );
  }

  return body as TResponse;
}

export const authApi = {
  sendVerificationCode(
    input: SendVerificationCodeInput
  ): Promise<VerificationCodeResponse> {
    return requestJson("/api/auth/verification-codes", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },

  sendPasswordResetCode(phone: string): Promise<VerificationCodeResponse> {
    return requestJson("/api/auth/forgot-password/verification-codes", {
      method: "POST",
      body: JSON.stringify({ phone })
    });
  },

  loginByCode(input: LoginByCodeInput): Promise<AuthSessionResponse> {
    return requestJson("/api/auth/login/code", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },

  loginByPassword(input: LoginByPasswordInput): Promise<AuthSessionResponse> {
    return requestJson("/api/auth/login/password", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },

  register(input: RegisterWithPasswordInput): Promise<AuthSessionResponse> {
    return requestJson("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },

  resetPassword(input: ResetPasswordInput): Promise<{ requiresRelogin: true }> {
    return requestJson("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },

  changePassword(
    token: string,
    input: ChangePasswordInput
  ): Promise<{ requiresRelogin: true }> {
    return requestJson("/api/auth/change-password", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`
      },
      body: JSON.stringify(input)
    });
  },

  logout(token: string): Promise<{ success: true }> {
    return requestJson("/api/auth/logout", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`
      }
    });
  },

  getCurrentSession(token: string): Promise<CurrentSessionResponse> {
    return requestJson("/api/auth/session", {
      headers: {
        authorization: `Bearer ${token}`
      }
    });
  }
};
