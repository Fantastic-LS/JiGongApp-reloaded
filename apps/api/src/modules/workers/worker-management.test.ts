import { Role, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it } from "vitest";

import { createApiApp } from "../../app.js";
import { authRepository } from "../auth/repository.js";
import { companiesRepository } from "../companies/repository.js";
import { workersRepository } from "./repository.js";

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

describe("worker management API", () => {
  beforeEach(async () => {
    process.env.ALLOW_DEV_VERIFICATION_CODE = "true";
    await companiesRepository.resetForTests();
    await authRepository.resetForTests();
    await workersRepository.resetForTests();
  });

  it("lets MAIN_BOSS create assigned and unassigned workers and filter them", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const leader = await registerUser(app, "13900139000");
    const created = await createCompany(app, main.token);
    const leaderMember = await inviteAndAcceptMember(app, {
      mainToken: main.token,
      memberToken: leader.token,
      companyId: created.company.id,
      phone: leader.user.phone,
      role: Role.TEAM_LEADER
    });

    const assigned = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Assigned Worker",
        phone: "13600136000",
        ownerMemberId: leaderMember.id,
        remark: "Owned by team leader"
      }
    });
    expect(assigned.statusCode).toBe(201);
    expect(assigned.json().ownerMemberId).toBe(leaderMember.id);

    const unassigned = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Unassigned Worker",
        phone: "13700137000"
      }
    });
    expect(unassigned.statusCode).toBe(201);
    expect(unassigned.json().ownerMemberId).toBeNull();

    const unassignedList = await app.inject({
      method: "GET",
      url: `/api/workers/list?companyId=${created.company.id}&ownerMemberId=UNASSIGNED`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(unassignedList.statusCode).toBe(200);
    expect(unassignedList.json()).toHaveLength(1);
    expect(unassignedList.json()[0].name).toBe("Unassigned Worker");

    const ownerList = await app.inject({
      method: "GET",
      url: `/api/workers/list?companyId=${created.company.id}&ownerMemberId=${leaderMember.id}&search=assigned`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(ownerList.statusCode).toBe(200);
    expect(ownerList.json()).toHaveLength(1);
    expect(ownerList.json()[0].name).toBe("Assigned Worker");

    await app.close();
  });

  it("scopes TEAM_LEADER to own workers and blocks delete or owner changes", async () => {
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
      headers: { authorization: `Bearer ${leader.token}` },
      payload: {
        companyId: created.company.id,
        name: "Leader Worker",
        ownerMemberId: otherLeaderMember.id
      }
    });
    expect(ownWorker.statusCode).toBe(201);
    expect(ownWorker.json().ownerMemberId).toBe(leaderMember.id);

    const otherWorker = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Other Leader Worker",
        ownerMemberId: otherLeaderMember.id
      }
    });
    expect(otherWorker.statusCode).toBe(201);

    const visibleList = await app.inject({
      method: "GET",
      url: `/api/workers/list?companyId=${created.company.id}`,
      headers: { authorization: `Bearer ${leader.token}` }
    });
    expect(visibleList.statusCode).toBe(200);
    expect(visibleList.json()).toHaveLength(1);
    expect(visibleList.json()[0].id).toBe(ownWorker.json().id);

    const otherDetail = await app.inject({
      method: "GET",
      url: `/api/workers/${otherWorker.json().id}`,
      headers: { authorization: `Bearer ${leader.token}` }
    });
    expect(otherDetail.statusCode).toBe(403);

    const ownerChange = await app.inject({
      method: "PATCH",
      url: `/api/workers/${ownWorker.json().id}`,
      headers: { authorization: `Bearer ${leader.token}` },
      payload: { ownerMemberId: otherLeaderMember.id }
    });
    expect(ownerChange.statusCode).toBe(403);

    const deleteWorker = await app.inject({
      method: "DELETE",
      url: `/api/workers/${ownWorker.json().id}`,
      headers: { authorization: `Bearer ${leader.token}` }
    });
    expect(deleteWorker.statusCode).toBe(403);

    await app.close();
  });

  it("lets DEPUTY_BOSS view all and edit basic fields but not assign owners", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const deputy = await registerUser(app, "13900139000");
    const leader = await registerUser(app, "13700137000");
    const created = await createCompany(app, main.token);
    await inviteAndAcceptMember(app, {
      mainToken: main.token,
      memberToken: deputy.token,
      companyId: created.company.id,
      phone: deputy.user.phone,
      role: Role.DEPUTY_BOSS
    });
    const leaderMember = await inviteAndAcceptMember(app, {
      mainToken: main.token,
      memberToken: leader.token,
      companyId: created.company.id,
      phone: leader.user.phone,
      role: Role.TEAM_LEADER
    });

    const worker = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Editable Worker"
      }
    });
    expect(worker.statusCode).toBe(201);

    const list = await app.inject({
      method: "GET",
      url: `/api/workers/list?companyId=${created.company.id}`,
      headers: { authorization: `Bearer ${deputy.token}` }
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toHaveLength(1);

    const edit = await app.inject({
      method: "PATCH",
      url: `/api/workers/${worker.json().id}`,
      headers: { authorization: `Bearer ${deputy.token}` },
      payload: { name: "Edited By Deputy", remark: "Basic edit" }
    });
    expect(edit.statusCode).toBe(200);
    expect(edit.json().name).toBe("Edited By Deputy");

    const assign = await app.inject({
      method: "PATCH",
      url: `/api/workers/${worker.json().id}`,
      headers: { authorization: `Bearer ${deputy.token}` },
      payload: { ownerMemberId: leaderMember.id }
    });
    expect(assign.statusCode).toBe(403);

    await app.close();
  });

  it("returns worker detail totals, selected range stats, latest date, and history", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const created = await createCompany(app, main.token);

    const workerResponse = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        name: "Stats Worker"
      }
    });
    expect(workerResponse.statusCode).toBe(201);
    const workerId = workerResponse.json<{ id: string }>().id;

    await workersRepository.addWorkLogForTests({
      companyId: created.company.id,
      workerId,
      workDate: "2026-04-01",
      workUnit: WorkUnit.FULL_DAY
    });
    await workersRepository.addWorkLogForTests({
      companyId: created.company.id,
      workerId,
      workDate: "2026-04-05",
      workUnit: WorkUnit.HALF_DAY,
      remark: "range remark"
    });
    await workersRepository.addWorkLogForTests({
      companyId: created.company.id,
      workerId,
      workDate: "2026-05-01",
      workUnit: WorkUnit.OVERTIME_HALF_DAY,
      remark: "overtime remark"
    });

    const detail = await app.inject({
      method: "GET",
      url: `/api/workers/${workerId}?startDate=2026-04-01&endDate=2026-04-30`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(detail.statusCode).toBe(200);
    const body = detail.json();

    expect(body.stats.totalWorkDays).toBe(2);
    expect(body.stats.totalRecordCount).toBe(3);
    expect(body.stats.halfDayRecordCount).toBe(1);
    expect(body.stats.overtimeRecordCount).toBe(1);
    expect(body.stats.recordsWithRemarksCount).toBe(2);
    expect(body.stats.averageWorkDaysPerRecord).toBeCloseTo(2 / 3);
    expect(body.stats.latestWorkDate).toBe("2026-05-01");
    expect(body.stats.selectedRange.totalWorkDays).toBe(1.5);
    expect(body.stats.selectedRange.totalRecordCount).toBe(2);
    expect(body.stats.selectedRange.halfDayRecordCount).toBe(1);
    expect(body.stats.selectedRange.overtimeRecordCount).toBe(0);
    expect(body.stats.selectedRange.recordsWithRemarksCount).toBe(1);
    expect(body.stats.selectedRange.averageWorkDaysPerRecord).toBe(0.75);
    expect(body.historicalWorkLogs).toHaveLength(3);

    await app.close();
  });
});
