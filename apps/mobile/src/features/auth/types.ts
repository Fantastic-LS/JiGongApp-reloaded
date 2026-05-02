export type AuthUser = {
  id: string;
  phone: string;
  passwordChangedAt: string | null;
  sessionVersion: number;
};

export type AuthSessionResponse = {
  token: string;
  user: AuthUser;
  expiresAt: string;
};

export type CurrentSessionResponse = {
  user: AuthUser;
  session: {
    id: string;
    expiresAt: string;
    sessionVersion: number;
  };
};

export type VerificationCodeResponse = {
  expiresAt: string;
  retryAfterSeconds: number;
  devVerificationCode?: string;
};

export type AuthApiError = {
  success: false;
  code: string;
  message: string;
};
