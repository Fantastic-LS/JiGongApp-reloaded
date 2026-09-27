import { describe, expect, it } from "vitest";

import { isSessionInvalidationError } from "./sessionInvalidation";

describe("isSessionInvalidationError", () => {
  it("recognizes known session invalidation codes", () => {
    expect(isSessionInvalidationError({ code: "SESSION_INVALID" })).toBe(true);
    expect(isSessionInvalidationError({ code: "TOKEN_INVALID" })).toBe(true);
  });

  it("ignores unrelated errors", () => {
    expect(isSessionInvalidationError({ code: "REQUEST_FAILED" })).toBe(false);
    expect(isSessionInvalidationError(new Error("network"))).toBe(false);
    expect(isSessionInvalidationError(null)).toBe(false);
  });
});
