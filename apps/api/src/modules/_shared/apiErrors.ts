import type { FastifyReply } from "fastify";

import { AuthError } from "../auth/service.js";

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export async function sendApiError(
  reply: FastifyReply,
  error: unknown
): Promise<void> {
  if (error instanceof ApiError || error instanceof AuthError) {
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
