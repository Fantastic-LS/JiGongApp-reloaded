import { Role, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it } from "vitest";

import { createApiApp } from "../../app.js";
import { authRepository } from "../auth/repository.js";
import { companiesRepository } from "../companies/repository.js";
import { workersRepository } from "../workers/repository.js";
import { workLogsRepository } from "./repository.js";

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

async function createWorker(
  app: TestApp,
  input: {
    token: string;
    companyId: string;
    name: string;
    ownerMemberId?: string;
  }
) {
  const response = await app.inject({
    method: "POST",
    url: "/api/workers",
    headers: { authorization: `Bearer ${input.token}` },
    payload: {
      companyId: input.companyId,
      name: input.name,
      ownerMemberId: input.ownerMemberId
    }
  });

  expect(response.statusCode).toBe(201);
  return response.json<{ id: string; ownerMemberId: string | null }>();
}

describe("single-worker work logging API", () => {
  beforeEach(async () => {
    process.env.ALLOW_DEV_VERIFICATION_CODE = "true";
    await companiesRepository.resetForTests();
    await authRepository.resetForTests();
    workersRepository.resetForTests();
    workLogsRepository.resetForTests();
  });

  it("creates historical work logs and rejects duplicate worker/date records", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const created = await createCompany(app, main.token);
    const worker = await createWorker(app, {
      token: main.token,
      companyId: created.company.id,
      name: "Worker A"
    });

    const create = await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: worker.id,
        workDate: "2026-04-01",
        workUnit: WorkUnit.FULL_DAY,
        remark: "Historical entry"
      }
    });
    expect(create.statusCode).toBe(201);
    expect(create.json().workDate).toBe("2026-04-01");

    const duplicate = await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: worker.id,
        workDate: "2026-04-01",
        workUnit: WorkUnit.HALF_DAY
      }
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().code).toBe("WORK_LOG_DUPLICATE");

    const list = await app.inject({
      method: "GET",
      url: `/api/work-logs/list?companyId=${created.company.id}&workerId=${worker.id}`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toHaveLength(1);

    await app.close();
  });

  it("edits and soft deletes existing records without creating duplicates", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const deputy = await registerUser(app, "13900139000");
    const created = await createCompany(app, main.token);
    await inviteAndAcceptMember(app, {
      mainToken: main.token,
      memberToken: deputy.token,
      companyId: created.company.id,
      phone: deputy.user.phone,
      role: Role.DEPUTY_BOSS
    });
    const worker = await createWorker(app, {
      token: main.token,
      companyId: created.company.id,
      name: "Worker A"
    });
    const first = await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: worker.id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.HALF_DAY
      }
    });
    const second = await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: worker.id,
        workDate: "2026-05-02",
        workUnit: WorkUnit.FULL_DAY
      }
    });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);

    const edit = await app.inject({
      method: "PATCH",
      url: `/api/work-logs/${first.json().id}`,
      headers: { authorization: `Bearer ${deputy.token}` },
      payload: {
        workUnit: WorkUnit.OVERTIME_HALF_DAY,
        remark: "Edited"
      }
    });
    expect(edit.statusCode).toBe(200);
    expect(edit.json().workUnit).toBe(WorkUnit.OVERTIME_HALF_DAY);

    const duplicateEdit = await app.inject({
      method: "PATCH",
      url: `/api/work-logs/${first.json().id}`,
      headers: { authorization: `Bearer ${deputy.token}` },
      payload: { workDate: "2026-05-02" }
    });
    expect(duplicateEdit.statusCode).toBe(409);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/work-logs/${first.json().id}`,
      headers: { authorization: `Bearer ${deputy.token}` }
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json().deletedAt).not.toBeNull();

    const detailAfterDelete = await app.inject({
      method: "GET",
      url: `/api/work-logs/${first.json().id}`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(detailAfterDelete.statusCode).toBe(404);

    await app.close();
  });

  it("scopes TEAM_LEADER work logging to own assigned workers", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const leader = await registerUser(app, "13900139000");
    const otherLeader = await registerUser(app, "13700137000");
    const created = await createCompany(app, main.token);
    const leaderMember = await inviteAndAcceptMember(app, {
      mainToken: main.token,
      memberToken: leader.token,
      companyId: created.company.id,
      phone: leader.user.phone,
      role: Role.TEAM_LEADER
    });
    const otherLeaderMember = await inviteAndAcceptMember(app, {
      mainToken: main.token,
      memberToken: otherLeader.token,
      companyId: created.company.id,
      phone: otherLeader.user.phone,
      role: Role.TEAM_LEADER
    });
    const ownWorker = await createWorker(app, {
      token: main.token,
      companyId: created.company.id,
      name: "Own Worker",
      ownerMemberId: leaderMember.id
    });
    const otherWorker = await createWorker(app, {
      token: main.token,
      companyId: created.company.id,
      name: "Other Worker",
      ownerMemberId: otherLeaderMember.id
    });

    const ownCreate = await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${leader.token}` },
      payload: {
        companyId: created.company.id,
        workerId: ownWorker.id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY
      }
    });
    expect(ownCreate.statusCode).toBe(201);

    const otherCreate = await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${leader.token}` },
      payload: {
        companyId: created.company.id,
        workerId: otherWorker.id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY
      }
    });
    expect(otherCreate.statusCode).toBe(403);

    const deleteOwn = await app.inject({
      method: "DELETE",
      url: `/api/work-logs/${ownCreate.json().id}`,
      headers: { authorization: `Bearer ${leader.token}` }
    });
    expect(deleteOwn.statusCode).toBe(403);

    await app.close();
  });
});
