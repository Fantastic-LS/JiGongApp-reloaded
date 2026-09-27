import { Role, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it } from "vitest";

import { createApiApp } from "../../app.js";
import { authRepository } from "../auth/repository.js";
import { companiesRepository } from "../companies/repository.js";
import { workLogsRepository } from "../work-logs/repository.js";
import { workersRepository } from "../workers/repository.js";

type TestApp = Awaited<ReturnType<typeof createApiApp>>;

const password = "password123";

async function registerUser(app: TestApp, phone: string) {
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

async function createCompany(app: TestApp, token: string) {
  const response = await app.inject({
    method: "POST",
    url: "/api/companies",
    headers: { authorization: `Bearer ${token}` },
    payload: { name: "Construction Crew" }
  });

  expect(response.statusCode).toBe(201);
  return response.json<{
    company: { id: string };
    member: { id: string; role: Role };
  }>();
}

async function inviteAndAcceptMember(
  app: TestApp,
  input: {
    mainToken: string;
    memberToken: string;
    companyId: string;
    phone: string;
    role: "DEPUTY_BOSS" | "TEAM_LEADER";
  }
) {
  const invitation = await app.inject({
    method: "POST",
    url: "/api/invitations",
    headers: { authorization: `Bearer ${input.mainToken}` },
    payload: {
      companyId: input.companyId,
      phone: input.phone,
      role: input.role
    }
  });
  expect(invitation.statusCode).toBe(201);

  const accepted = await app.inject({
    method: "POST",
    url: `/api/invitations/${invitation.json<{ id: string }>().id}/accept`,
    headers: { authorization: `Bearer ${input.memberToken}` }
  });
  expect(accepted.statusCode).toBe(200);

  return accepted.json<{ member: { id: string; role: Role } }>().member;
}

describe("exports API", () => {
  beforeEach(async () => {
    process.env.ALLOW_DEV_VERIFICATION_CODE = "true";
    await companiesRepository.resetForTests();
    await authRepository.resetForTests();
    await workersRepository.resetForTests();
    await workLogsRepository.resetForTests();
  });

  it("lets MAIN_BOSS export CSV content for all visible workers", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const created = await createCompany(app, main.token);

    const worker = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Export Worker"
      }
    });
    expect(worker.statusCode).toBe(201);

    await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: worker.json<{ id: string }>().id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY,
        remark: "export note",
        correctionReason: "根据考勤记录补录"
      }
    });

    const exported = await app.inject({
      method: "POST",
      url: "/api/exports/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        scope: "ALL_WORKERS",
        startDate: "2026-05-01",
        endDate: "2026-05-31"
      }
    });
    expect(exported.statusCode).toBe(200);
    expect(exported.json().rowCount).toBe(1);
    expect(exported.json().fileName).toContain("all_workers");
    expect(exported.json().content).toContain("工人姓名");
    expect(exported.json().content).toContain("Export Worker");

    await app.close();
  });

  it("blocks TEAM_LEADER from exporting all workers", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const leader = await registerUser(app, "13900139000");
    const created = await createCompany(app, main.token);
    await inviteAndAcceptMember(app, {
      mainToken: main.token,
      memberToken: leader.token,
      companyId: created.company.id,
      phone: leader.user.phone,
      role: Role.TEAM_LEADER
    });

    const exported = await app.inject({
      method: "POST",
      url: "/api/exports/work-logs",
      headers: { authorization: `Bearer ${leader.token}` },
      payload: {
        companyId: created.company.id,
        scope: "ALL_WORKERS"
      }
    });
    expect(exported.statusCode).toBe(403);
    expect(exported.json().code).toBe("PERMISSION_DENIED");

    await app.close();
  });
});
