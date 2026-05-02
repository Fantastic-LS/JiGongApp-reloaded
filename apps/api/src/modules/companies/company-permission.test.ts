import { beforeEach, describe, expect, it } from "vitest";
import { Role } from "@worklog/shared";

import { createApiApp } from "../../app.js";
import { authRepository } from "../auth/repository.js";
import { companiesRepository } from "./repository.js";

const password = "password123";

async function registerUser(app: Awaited<ReturnType<typeof createApiApp>>, phone: string) {
  const codeResponse = await app.inject({
    method: "POST",
    url: "/api/auth/verification-codes",
    payload: { phone, purpose: "REGISTER" }
  });
  const code = codeResponse.json<{ devVerificationCode: string }>().devVerificationCode;

  const registerResponse = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { phone, code, password }
  });

  expect(registerResponse.statusCode).toBe(201);
  return registerResponse.json<{ token: string; user: { id: string; phone: string } }>();
}

async function createCompany(
  app: Awaited<ReturnType<typeof createApiApp>>,
  token: string
) {
  const response = await app.inject({
    method: "POST",
    url: "/api/companies",
    headers: { authorization: `Bearer ${token}` },
    payload: { name: "示例施工队" }
  });

  expect(response.statusCode).toBe(201);
  return response.json<{
    company: { id: string; name: string };
    member: { id: string; role: Role };
  }>();
}

describe("company collaboration and permissions API", () => {
  beforeEach(async () => {
    process.env.ALLOW_DEV_VERIFICATION_CODE = "true";
    await companiesRepository.resetForTests();
    await authRepository.resetForTests();
  });

  it("creates one company for the current user and rejects multi-company creation", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");

    const created = await createCompany(app, main.token);
    expect(created.member.role).toBe(Role.MAIN_BOSS);

    const current = await app.inject({
      method: "GET",
      url: "/api/companies/current",
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(current.statusCode).toBe(200);
    expect(current.json().company.id).toBe(created.company.id);

    const secondCompany = await app.inject({
      method: "POST",
      url: "/api/companies",
      headers: { authorization: `Bearer ${main.token}` },
      payload: { name: "另一个施工队" }
    });
    expect(secondCompany.statusCode).toBe(409);

    await app.close();
  });

  it("lets MAIN_BOSS invite a member and lets the invited user accept after login", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const deputy = await registerUser(app, "13900139000");
    const created = await createCompany(app, main.token);

    const invitation = await app.inject({
      method: "POST",
      url: "/api/invitations",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        phone: deputy.user.phone,
        role: Role.DEPUTY_BOSS
      }
    });
    expect(invitation.statusCode).toBe(201);
    const invitationBody = invitation.json<{ id: string }>();

    const pending = await app.inject({
      method: "GET",
      url: "/api/invitations/pending",
      headers: { authorization: `Bearer ${deputy.token}` }
    });
    expect(pending.statusCode).toBe(200);
    expect(pending.json()).toHaveLength(1);

    const accepted = await app.inject({
      method: "POST",
      url: `/api/invitations/${invitationBody.id}/accept`,
      headers: { authorization: `Bearer ${deputy.token}` }
    });
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json().member.role).toBe(Role.DEPUTY_BOSS);

    const members = await app.inject({
      method: "GET",
      url: `/api/members/list?companyId=${created.company.id}`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(members.statusCode).toBe(200);
    expect(members.json()).toHaveLength(2);

    await app.close();
  });

  it("enforces invitation permissions and target role restrictions", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const deputy = await registerUser(app, "13900139000");
    const target = await registerUser(app, "13700137000");
    const created = await createCompany(app, main.token);

    const invalidRole = await app.inject({
      method: "POST",
      url: "/api/invitations",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        phone: target.user.phone,
        role: Role.MAIN_BOSS
      }
    });
    expect(invalidRole.statusCode).toBe(400);

    const invitation = await app.inject({
      method: "POST",
      url: "/api/invitations",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        phone: deputy.user.phone,
        role: Role.DEPUTY_BOSS
      }
    });
    const accepted = await app.inject({
      method: "POST",
      url: `/api/invitations/${invitation.json<{ id: string }>().id}/accept`,
      headers: { authorization: `Bearer ${deputy.token}` }
    });
    expect(accepted.statusCode).toBe(200);

    const deputyInvite = await app.inject({
      method: "POST",
      url: "/api/invitations",
      headers: { authorization: `Bearer ${deputy.token}` },
      payload: {
        companyId: created.company.id,
        phone: target.user.phone,
        role: Role.TEAM_LEADER
      }
    });
    expect(deputyInvite.statusCode).toBe(403);

    await app.close();
  });

  it("allows MAIN_BOSS to update and remove non-owner members while blocking non-main bosses", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const deputy = await registerUser(app, "13900139000");
    const created = await createCompany(app, main.token);

    const invitation = await app.inject({
      method: "POST",
      url: "/api/invitations",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        phone: deputy.user.phone,
        role: Role.DEPUTY_BOSS
      }
    });
    const accepted = await app.inject({
      method: "POST",
      url: `/api/invitations/${invitation.json<{ id: string }>().id}/accept`,
      headers: { authorization: `Bearer ${deputy.token}` }
    });
    const deputyMemberId = accepted.json<{ member: { id: string } }>().member.id;

    const deputyRoleUpdate = await app.inject({
      method: "PATCH",
      url: `/api/members/${created.member.id}/role`,
      headers: { authorization: `Bearer ${deputy.token}` },
      payload: { role: Role.TEAM_LEADER }
    });
    expect(deputyRoleUpdate.statusCode).toBe(403);

    const roleUpdate = await app.inject({
      method: "PATCH",
      url: `/api/members/${deputyMemberId}/role`,
      headers: { authorization: `Bearer ${main.token}` },
      payload: { role: Role.TEAM_LEADER }
    });
    expect(roleUpdate.statusCode).toBe(200);
    expect(roleUpdate.json().role).toBe(Role.TEAM_LEADER);

    const remove = await app.inject({
      method: "DELETE",
      url: `/api/members/${deputyMemberId}`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(remove.statusCode).toBe(200);

    const removedCurrent = await app.inject({
      method: "GET",
      url: "/api/companies/current",
      headers: { authorization: `Bearer ${deputy.token}` }
    });
    expect(removedCurrent.statusCode).toBe(200);
    expect(removedCurrent.json().company).toBeNull();

    await app.close();
  });

  it("rejects expired and wrong-phone invitation acceptance", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const invited = await registerUser(app, "13900139000");
    const other = await registerUser(app, "13700137000");
    const created = await createCompany(app, main.token);

    const wrongPhoneInvitation = await app.inject({
      method: "POST",
      url: "/api/invitations",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        phone: invited.user.phone,
        role: Role.TEAM_LEADER
      }
    });
    const wrongPhoneAccept = await app.inject({
      method: "POST",
      url: `/api/invitations/${wrongPhoneInvitation.json<{ id: string }>().id}/accept`,
      headers: { authorization: `Bearer ${other.token}` }
    });
    expect(wrongPhoneAccept.statusCode).toBe(403);

    const expired = await companiesRepository.createInvitation(
      {
        companyId: created.company.id,
        phone: other.user.phone,
        role: Role.TEAM_LEADER,
        invitedByUserId: main.user.id,
        expiresAt: new Date("2026-04-29T00:00:00.000Z")
      },
      new Date("2026-04-28T00:00:00.000Z")
    );
    const expiredAccept = await app.inject({
      method: "POST",
      url: `/api/invitations/${expired.id}/accept`,
      headers: { authorization: `Bearer ${other.token}` }
    });
    expect(expiredAccept.statusCode).toBe(410);

    await app.close();
  });
});
