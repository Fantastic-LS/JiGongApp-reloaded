import type {
  ChangePasswordInput,
  LoginByCodeInput,
  LoginByPasswordInput,
  RegisterWithPasswordInput,
  ResetPasswordInput,
  SendVerificationCodeInput,
  VerificationCodePurposeInput
} from "@worklog/shared";

import {
  authRepository,
  type AuthRepository,
  type AuthSessionRecord,
  type AuthUserRecord,
  type PublicAuthUser
} from "./repository.js";

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export type AuthSessionPayload = {
  token: string;
  user: PublicAuthUser;
  expiresAt: string;
};

export type CurrentSessionPayload = {
  user: PublicAuthUser;
  session: {
    id: string;
    expiresAt: string;
    sessionVersion: number;
  };
};

export type AuthenticatedUser = PublicAuthUser;

type VerificationCodeResponse = {
  expiresAt: string;
  retryAfterSeconds: number;
  devVerificationCode?: string;
};

const minimumCodeIntervalMs = 60 * 1000;

export class AuthService {
  constructor(private readonly repository: AuthRepository) {}

  async sendVerificationCode(
    input: SendVerificationCodeInput
  ): Promise<VerificationCodeResponse> {
    return this.issueCode(input.phone, input.purpose);
  }

  async sendPasswordResetCode(phone: string): Promise<VerificationCodeResponse> {
    return this.issueCode(phone, "RESET_PASSWORD");
  }

  async loginByCode(input: LoginByCodeInput): Promise<AuthSessionPayload> {
    const user = await this.repository.findUserByPhone(input.phone);

    if (!user) {
      throw new AuthError(401, "INVALID_CREDENTIALS", "手机号或验证码不正确");
    }

    await this.assertCode(input.phone, "LOGIN", input.code);
    return this.createSession(user);
  }

  async loginByPassword(input: LoginByPasswordInput): Promise<AuthSessionPayload> {
    await this.assertLoginNotRateLimited(input.phone);

    const user = await this.repository.findUserByPhone(input.phone);

    if (!user || !this.repository.verifyPassword(user, input.password)) {
      await this.repository.recordLoginFailure(input.phone);
      throw new AuthError(401, "INVALID_CREDENTIALS", "手机号或密码不正确");
    }

    await this.repository.clearLoginFailures(input.phone);
    return this.createSession(user);
  }

  async register(input: RegisterWithPasswordInput): Promise<AuthSessionPayload> {
    const existing = await this.repository.findUserByPhone(input.phone);

    if (existing) {
      throw new AuthError(409, "PHONE_ALREADY_REGISTERED", "该手机号已注册");
    }

    await this.assertCode(input.phone, "REGISTER", input.code);
    const user = await this.repository.createUser(input.phone, input.password);
    return this.createSession(user);
  }

  async resetPassword(input: ResetPasswordInput): Promise<{ requiresRelogin: true }> {
    const user = await this.repository.findUserByPhone(input.phone);

    if (!user) {
      throw new AuthError(401, "INVALID_VERIFICATION", "验证码不正确或已过期");
    }

    await this.assertCode(input.phone, "RESET_PASSWORD", input.code);
    const updatedUser = await this.repository.updatePassword(user, input.newPassword);
    await this.repository.revokeUserSessions(updatedUser.id);
    return { requiresRelogin: true };
  }

  async changePassword(
    token: string,
    input: ChangePasswordInput
  ): Promise<{ requiresRelogin: true }> {
    const { user } = await this.requireSession(token);

    if (!this.repository.verifyPassword(user, input.currentPassword)) {
      throw new AuthError(401, "INVALID_CREDENTIALS", "当前密码不正确");
    }

    const updatedUser = await this.repository.updatePassword(user, input.newPassword);
    await this.repository.revokeUserSessions(updatedUser.id);
    return { requiresRelogin: true };
  }

  async logout(token: string): Promise<{ success: true }> {
    const session = await this.repository.findValidSessionByToken(token);

    if (session) {
      await this.repository.revokeSession(session);
    }

    return { success: true };
  }

  async getCurrentSession(token: string): Promise<CurrentSessionPayload> {
    const { session, user } = await this.requireSession(token);

    return {
      user: this.repository.toPublicUser(user),
      session: {
        id: session.id,
        expiresAt: session.expiresAt.toISOString(),
        sessionVersion: session.sessionVersion
      }
    };
  }

  async requireAuthenticatedUser(token: string): Promise<AuthenticatedUser> {
    const { user } = await this.requireSession(token);
    return this.repository.toPublicUser(user);
  }

  private async issueCode(
    phone: string,
    purpose: VerificationCodePurposeInput
  ): Promise<VerificationCodeResponse> {
    const lastSentAt = await this.repository.getLastCodeSentAt(phone, purpose);
    const now = new Date();

    if (lastSentAt && now.getTime() - lastSentAt.getTime() < minimumCodeIntervalMs) {
      throw new AuthError(429, "CODE_RATE_LIMITED", "验证码发送过于频繁，请稍后再试");
    }

    const { code, record } = await this.repository.createVerificationCode(
      phone,
      purpose,
      now
    );
    const response: VerificationCodeResponse = {
      expiresAt: record.expiresAt.toISOString(),
      retryAfterSeconds: Math.floor(minimumCodeIntervalMs / 1000)
    };

    if (process.env.ALLOW_DEV_VERIFICATION_CODE === "true") {
      response.devVerificationCode = code;
    }

    return response;
  }

  private async assertCode(
    phone: string,
    purpose: VerificationCodePurposeInput,
    code: string
  ): Promise<void> {
    if (!(await this.repository.consumeVerificationCode(phone, purpose, code))) {
      throw new AuthError(401, "INVALID_VERIFICATION", "验证码不正确或已过期");
    }
  }

  private async assertLoginNotRateLimited(phone: string): Promise<void> {
    const failure = await this.repository.getLoginFailure(phone);

    if (!failure) {
      return;
    }

    if (new Date().getTime() - failure.firstFailedAt.getTime() > 5 * 60 * 1000) {
      await this.repository.clearLoginFailures(phone);
      return;
    }

    if (failure.count >= 5) {
      throw new AuthError(429, "LOGIN_RATE_LIMITED", "登录尝试过多，请稍后再试");
    }
  }

  private async createSession(user: AuthUserRecord): Promise<AuthSessionPayload> {
    const { session, token } = await this.repository.createSession(user);

    return {
      token,
      user: this.repository.toPublicUser(user),
      expiresAt: session.expiresAt.toISOString()
    };
  }

  private async requireSession(
    token: string
  ): Promise<{ session: AuthSessionRecord; user: AuthUserRecord }> {
    const session = await this.repository.findValidSessionByToken(token);

    if (!session) {
      throw new AuthError(401, "SESSION_INVALID", "登录状态已失效，请重新登录");
    }

    const user = await this.repository.findUserById(session.userId);

    if (!user) {
      throw new AuthError(401, "SESSION_INVALID", "登录状态已失效，请重新登录");
    }

    return { session, user };
  }
}

export const authService = new AuthService(authRepository);
