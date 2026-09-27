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

describe("statistics API", () => {
  beforeEach(async () => {
    process.env.ALLOW_DEV_VERIFICATION_CODE = "true";
    await companiesRepository.resetForTests();
    await authRepository.resetForTests();
    await workersRepository.resetForTests();
    await workLogsRepository.resetForTests();
  });

  it("returns dashboard and monthly summary with correct scope and calculations", async () => {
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

    const ownWorker = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Own Worker",
        ownerMemberId: leaderMember.id
      }
    });
    const otherWorker = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Other Worker",
        ownerMemberId: otherLeaderMember.id
      }
    });
    expect(ownWorker.statusCode).toBe(201);
    expect(otherWorker.statusCode).toBe(201);

    await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: ownWorker.json<{ id: string }>().id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY,
        remark: "main note",
        correctionReason: "根据考勤记录补录"
      }
    });
    await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: ownWorker.json<{ id: string }>().id,
        workDate: "2026-05-02",
        workUnit: WorkUnit.HALF_DAY,
        correctionReason: "根据考勤记录补录"
      }
    });
    await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: otherWorker.json<{ id: string }>().id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.OVERTIME_HALF_DAY,
        remark: "other note",
        correctionReason: "根据考勤记录补录"
      }
    });

    const dashboard = await app.inject({
      method: "GET",
      url: `/api/statistics/dashboard?companyId=${created.company.id}&businessDate=2026-05-01`,
      headers: { authorization: `Bearer ${leader.token}` }
    });
    expect(dashboard.statusCode).toBe(200);
    expect(dashboard.json().visibleWorkerCount).toBe(1);
    expect(dashboard.json().todayLoggedWorkerCount).toBe(1);
    expect(dashboard.json().todayTotalWorkDays).toBe(1);
    expect(dashboard.json().todayRecordsWithRemarksCount).toBe(1);
    expect(dashboard.json().recentWorkLogs).toHaveLength(2);

    const monthly = await app.inject({
      method: "GET",
      url: `/api/statistics/monthly-summary?companyId=${created.company.id}&month=2026-05`,
      headers: { authorization: `Bearer ${leader.token}` }
    });
    expect(monthly.statusCode).toBe(200);
    expect(monthly.json().visibleWorkerCount).toBe(1);
    expect(monthly.json().workersWithRecordsCount).toBe(1);
    expect(monthly.json().totalWorkDays).toBe(1.5);
    expect(monthly.json().totalRecordCount).toBe(2);
    expect(monthly.json().rows).toHaveLength(1);
    expect(monthly.json().rows[0].workerId).toBe(ownWorker.json<{ id: string }>().id);

    await app.close();
  });

  it("returns worker statistics only for visible workers", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const leader = await registerUser(app, "13900139000");
    const otherLeader = await registerUser(app, "13700137000");
    const created = await createCompany(app, main.token);
    await inviteAndAcceptMember(app, {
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

    const otherWorker = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Other Worker",
        ownerMemberId: otherLeaderMember.id
      }
    });
    expect(otherWorker.statusCode).toBe(201);

    const forbidden = await app.inject({
      method: "GET",
      url: `/api/statistics/workers/${otherWorker.json<{ id: string }>().id}`,
      headers: { authorization: `Bearer ${leader.token}` }
    });
    expect(forbidden.statusCode).toBe(403);

    await app.close();
  });
});
