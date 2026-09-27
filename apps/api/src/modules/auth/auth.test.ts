import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApiApp } from "../../app.js";
import { companiesRepository } from "../companies/repository.js";
import { authRepository, createAuthRepository } from "./repository.js";

const phone = "13800138000";
const password = "password123";
const newPassword = "newPassword123";
type CodePurpose = "LOGIN" | "REGISTER" | "RESET_PASSWORD";

async function createTestApp() {
  return createApiApp({ logger: false });
}

async function sendVerificationCode(
  app: FastifyInstance,
  purpose: CodePurpose,
  targetPhone = phone
) {
  const response = await app.inject({
    method: "POST",
    url:
      purpose === "RESET_PASSWORD"
        ? "/api/auth/forgot-password/verification-codes"
        : "/api/auth/verification-codes",
    payload:
      purpose === "RESET_PASSWORD"
        ? { phone: targetPhone }
        : { phone: targetPhone, purpose }
  });

  expect(response.statusCode).toBe(200);
  const body = response.json<{ devVerificationCode?: string }>();
  expect(body.devVerificationCode).toMatch(/^\d{6}$/);
  return body.devVerificationCode ?? "";
}

describe("auth API", () => {
  beforeEach(async () => {
    process.env.ALLOW_DEV_VERIFICATION_CODE = "true";
    await companiesRepository.resetForTests();
    await authRepository.resetForTests();
  });

  afterEach(() => {
    delete process.env.ALLOW_DEV_VERIFICATION_CODE;
  });

  it("registers with password and verification code, then reads current session", async () => {
    const app = await createTestApp();

    const registerCode = await sendVerificationCode(app, "REGISTER");

    const registerResponse = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { phone, code: registerCode, password }
    });

    expect(registerResponse.statusCode).toBe(201);
    const registerBody = registerResponse.json<{ token: string }>();

    const sessionResponse = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { authorization: `Bearer ${registerBody.token}` }
    });

    expect(sessionResponse.statusCode).toBe(200);
    expect(sessionResponse.json().user.phone).toBe(phone);

    await app.close();
  });

  it("logs in by password and by verification code", async () => {
    const app = await createTestApp();

    const registerCode = await sendVerificationCode(app, "REGISTER");
    await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { phone, code: registerCode, password }
    });

    const passwordLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login/password",
      payload: { phone, password }
    });
    expect(passwordLogin.statusCode).toBe(200);
    expect(passwordLogin.json().token).toBeTruthy();

    const loginCode = await sendVerificationCode(app, "LOGIN");
    const codeLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login/code",
      payload: { phone, code: loginCode }
    });
    expect(codeLogin.statusCode).toBe(200);
    expect(codeLogin.json().token).toBeTruthy();

    await app.close();
  });

  it("resets password by verification code and rejects the old password", async () => {
    const app = await createTestApp();

    const registerCode = await sendVerificationCode(app, "REGISTER");
    await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { phone, code: registerCode, password }
    });

    const resetCode = await sendVerificationCode(app, "RESET_PASSWORD");
    const reset = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: { phone, code: resetCode, newPassword }
    });
    expect(reset.statusCode).toBe(200);
    expect(reset.json().requiresRelogin).toBe(true);

    const oldPasswordLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login/password",
      payload: { phone, password }
    });
    expect(oldPasswordLogin.statusCode).toBe(401);

    const newPasswordLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login/password",
      payload: { phone, password: newPassword }
    });
    expect(newPasswordLogin.statusCode).toBe(200);

    await app.close();
  });

  it("invalidates all old sessions after password change", async () => {
    const app = await createTestApp();

    const registerCode = await sendVerificationCode(app, "REGISTER");
    await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { phone, code: registerCode, password }
    });

    const firstLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login/password",
      payload: { phone, password }
    });
    const secondLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login/password",
      payload: { phone, password }
    });
    const firstToken = firstLogin.json<{ token: string }>().token;
    const secondToken = secondLogin.json<{ token: string }>().token;

    const changePassword = await app.inject({
      method: "POST",
      url: "/api/auth/change-password",
      headers: { authorization: `Bearer ${secondToken}` },
      payload: { currentPassword: password, newPassword }
    });
    expect(changePassword.statusCode).toBe(200);
    expect(changePassword.json().requiresRelogin).toBe(true);

    const oldSession = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { authorization: `Bearer ${firstToken}` }
    });
    expect(oldSession.statusCode).toBe(401);

    const changingSession = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { authorization: `Bearer ${secondToken}` }
    });
    expect(changingSession.statusCode).toBe(401);

    await app.close();
  });

  it("logs out current session", async () => {
    const app = await createTestApp();

    const registerCode = await sendVerificationCode(app, "REGISTER");
    const register = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { phone, code: registerCode, password }
    });
    const token = register.json<{ token: string }>().token;

    const logout = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(logout.statusCode).toBe(200);

    const session = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(session.statusCode).toBe(401);

    await app.close();
  });

  it("rate limits repeated verification code requests", async () => {
    const app = await createTestApp();

    await sendVerificationCode(app, "LOGIN", "13900139000");
    const secondRequest = await app.inject({
      method: "POST",
      url: "/api/auth/verification-codes",
      payload: { phone: "13900139000", purpose: "LOGIN" }
    });

    expect(secondRequest.statusCode).toBe(429);

    await app.close();
  });

  it("does not expose verification codes unless development echo is enabled", async () => {
    delete process.env.ALLOW_DEV_VERIFICATION_CODE;
    const app = await createTestApp();

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/verification-codes",
      payload: { phone: "13700137000", purpose: "LOGIN" }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).not.toHaveProperty("devVerificationCode");

    await app.close();
  });

  it("expires verification codes and prevents code reuse", async () => {
    const repository = createAuthRepository();
    const now = new Date("2026-04-30T00:00:00.000Z");
    const { code } = await repository.createVerificationCode(phone, "LOGIN", now);

    await expect(
      repository.consumeVerificationCode(phone, "LOGIN", code, now)
    ).resolves.toBe(true);
    await expect(
      repository.consumeVerificationCode(phone, "LOGIN", code, now)
    ).resolves.toBe(false);

    const expired = await repository.createVerificationCode(phone, "LOGIN", now);
    await expect(
      repository.consumeVerificationCode(
        phone,
        "LOGIN",
        expired.code,
        new Date(now.getTime() + 6 * 60 * 1000)
      )
    ).resolves.toBe(false);
  });
});
