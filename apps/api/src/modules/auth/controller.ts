import type { FastifyReply, FastifyRequest } from "fastify";
import {
  changePasswordSchema,
  loginByCodeSchema,
  loginByPasswordSchema,
  registerWithPasswordSchema,
  resetPasswordSchema,
  sendVerificationCodeSchema
} from "@worklog/shared";

import { AuthError, authService, type AuthService } from "./service.js";

const forgotPasswordSendCodeSchema = sendVerificationCodeSchema.pick({
  phone: true
});

function getBearerToken(request: FastifyRequest): string {
  const header = request.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    throw new AuthError(401, "SESSION_INVALID", "登录状态已失效，请重新登录");
  }

  return header.slice("Bearer ".length).trim();
}

async function sendAuthError(reply: FastifyReply, error: unknown): Promise<void> {
  if (error instanceof AuthError) {
    await reply.status(error.statusCode).send({
      success: false,
      code: error.code,
      message: error.message
    });
    return;
  }

  if (
    error &&
    typeof error === "object" &&
    "name" in error &&
    error.name === "ZodError"
  ) {
    await reply.status(400).send({
      success: false,
      code: "VALIDATION_ERROR",
      message: "请求参数不正确"
    });
    return;
  }

  throw error;
}

export class AuthController {
  constructor(private readonly service: AuthService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send({
      module: "auth",
      path: "/api/auth",
      description: "账号登录、注册、短信验证码、密码重置和会话安全模块。",
      status: "implemented",
      endpoints: [
        "POST /api/auth/verification-codes",
        "POST /api/auth/login/code",
        "POST /api/auth/login/password",
        "POST /api/auth/register",
        "POST /api/auth/forgot-password/verification-codes",
        "POST /api/auth/reset-password",
        "POST /api/auth/change-password",
        "POST /api/auth/logout",
        "GET /api/auth/session"
      ]
    });
  }

  async sendVerificationCode(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const payload = sendVerificationCodeSchema.parse(request.body);
      await reply.send(await this.service.sendVerificationCode(payload));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }

  async loginByCode(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const payload = loginByCodeSchema.parse(request.body);
      await reply.send(await this.service.loginByCode(payload));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }

  async loginByPassword(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const payload = loginByPasswordSchema.parse(request.body);
      await reply.send(await this.service.loginByPassword(payload));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }

  async register(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const payload = registerWithPasswordSchema.parse(request.body);
      await reply.status(201).send(await this.service.register(payload));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }

  async sendPasswordResetCode(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const payload = forgotPasswordSendCodeSchema.parse(request.body);
      await reply.send(await this.service.sendPasswordResetCode(payload.phone));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }

  async resetPassword(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const payload = resetPasswordSchema.parse(request.body);
      await reply.send(await this.service.resetPassword(payload));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }

  async changePassword(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const token = getBearerToken(request);
      const payload = changePasswordSchema.parse(request.body);
      await reply.send(await this.service.changePassword(token, payload));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }

  async logout(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const token = getBearerToken(request);
      await reply.send(await this.service.logout(token));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }

  async getCurrentSession(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const token = getBearerToken(request);
      await reply.send(await this.service.getCurrentSession(token));
    } catch (error) {
      await sendAuthError(reply, error);
    }
  }
}

export const authController = new AuthController(authService);
