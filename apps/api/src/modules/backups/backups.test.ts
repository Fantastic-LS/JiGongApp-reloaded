import { Role, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it } from "vitest";

import { createApiApp } from "../../app.js";
import { authRepository } from "../auth/repository.js";
import { backupsRepository } from "./repository.js";
import { companiesRepository } from "../companies/repository.js";
import { workLogsRepository } from "../work-logs/repository.js";
import { workersRepository } from "../workers/repository.js";
import { syncRepository } from "../sync/repository.js";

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

describe("backups API", () => {
  beforeEach(async () => {
    process.env.ALLOW_DEV_VERIFICATION_CODE = "true";
    await backupsRepository.resetForTests();
    await companiesRepository.resetForTests();
    await authRepository.resetForTests();
    await workersRepository.resetForTests();
    await workLogsRepository.resetForTests();
    await syncRepository.resetForTests();
  });

  it("exports previewable backup content and restores server business data on confirmation", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const created = await createCompany(app, main.token);

    const workerA = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Backup Worker A"
      }
    });
    expect(workerA.statusCode).toBe(201);

    await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: workerA.json<{ id: string }>().id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY,
        correctionReason: "根据考勤记录补录"
      }
    });

    const exported = await app.inject({
      method: "POST",
      url: "/api/backups/export",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id
      }
    });
    expect(exported.statusCode).toBe(200);
    expect(exported.json().preview.workerCount).toBe(1);
    expect(exported.json().preview.workLogCount).toBe(1);

    const backup = JSON.parse(exported.json<{ content: string }>().content);

    const preview = await app.inject({
      method: "POST",
      url: "/api/backups/preview",
      headers: { authorization: `Bearer ${main.token}` },
      payload: { backup }
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.json().preview.workerCount).toBe(1);

    const workerB = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Backup Worker B"
      }
    });
    expect(workerB.statusCode).toBe(201);

    const restored = await app.inject({
      method: "POST",
      url: "/api/backups/restore",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        confirm: true,
        backup
      }
    });
    expect(restored.statusCode).toBe(200);
    expect(restored.json().restoredWorkers).toBe(1);
    expect(restored.json().restoredWorkLogs).toBe(1);

    const workerList = await app.inject({
      method: "GET",
      url: `/api/workers/list?companyId=${created.company.id}`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(workerList.statusCode).toBe(200);
    expect(workerList.json()).toHaveLength(1);
    expect(workerList.json()[0].name).toBe("Backup Worker A");

    const workLogList = await app.inject({
      method: "GET",
      url: `/api/work-logs/list?companyId=${created.company.id}`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(workLogList.statusCode).toBe(200);
    expect(workLogList.json()).toHaveLength(1);

    await app.close();
  });

  it("blocks TEAM_LEADER from exporting full backups", async () => {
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

    const denied = await app.inject({
      method: "POST",
      url: "/api/backups/export",
      headers: { authorization: `Bearer ${leader.token}` },
      payload: {
        companyId: created.company.id
      }
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().code).toBe("PERMISSION_DENIED");

    await app.close();
  });
});
