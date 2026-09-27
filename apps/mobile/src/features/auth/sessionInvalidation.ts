const invalidationCodes = new Set(["SESSION_INVALID", "TOKEN_INVALID"]);

type ErrorWithCode = {
  code?: unknown;
};

export function isSessionInvalidationError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const code = (error as ErrorWithCode).code;
  return typeof code === "string" && invalidationCodes.has(code);
}
