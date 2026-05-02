import type { FastifyRequest } from "fastify";

import { AuthError, authService, type AuthenticatedUser } from "../auth/service.js";

export function getBearerToken(request: FastifyRequest): string {
  const header = request.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    throw new AuthError(401, "SESSION_INVALID", "登录状态已失效，请重新登录");
  }

  const token = header.slice("Bearer ".length).trim();

  if (!token) {
    throw new AuthError(401, "SESSION_INVALID", "登录状态已失效，请重新登录");
  }

  return token;
}

export async function requireAuthenticatedUser(
  request: FastifyRequest
): Promise<AuthenticatedUser> {
  return authService.requireAuthenticatedUser(getBearerToken(request));
}
