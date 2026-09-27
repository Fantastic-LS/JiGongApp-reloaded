import { Role, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it } from "vitest";

import { createApiApp } from "../../app.js";
import { authRepository } from "../auth/repository.js";
import { companiesRepository } from "../companies/repository.js";
import { workersRepository } from "../workers/repository.js";
import { workLogsRepository } from "../work-logs/repository.js";
import { syncRepository } from "./repository.js";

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

function syncedWorkerPayload(input: {
  id: string;
  companyId: string;
  userId: string;
  name: string;
  ownerMemberId?: string | null;
}) {
  return {
    id: input.id,
    companyId: input.companyId,
    name: input.name,
    phone: null,
    ownerMemberId: input.ownerMemberId ?? null,
    remark: null,
    createdBy: input.userId,
    updatedBy: input.userId,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
    deletedAt: null,
    serverVersion: 0,
    syncStatus: "PENDING"
  };
}

describe("local-first sync API", () => {
  beforeEach(async () => {
    process.env.ALLOW_DEV_VERIFICATION_CODE = "true";
    await companiesRepository.resetForTests();
    await authRepository.resetForTests();
    await workersRepository.resetForTests();
    await workLogsRepository.resetForTests();
    await syncRepository.resetForTests();
  });

  it("applies worker mutations idempotently and pulls visible records", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const created = await createCompany(app, main.token);
    const workerId = "worker_client_001";
    const pushPayload = {
      companyId: created.company.id,
      mutations: [
        {
          clientMutationId: "mutation_worker_create_001",
          companyId: created.company.id,
          entityType: "workers",
          entityId: workerId,
          operation: "CREATE",
          payload: syncedWorkerPayload({
            id: workerId,
            companyId: created.company.id,
            userId: main.user.id,
            name: "Synced Worker"
          }),
          baseServerVersion: 0
        }
      ]
    };

    const firstPush = await app.inject({
      method: "POST",
      url: "/api/sync/push",
      headers: { authorization: `Bearer ${main.token}` },
      payload: pushPayload
    });
    expect(firstPush.statusCode).toBe(200);
    expect(firstPush.json().results[0].status).toBe("APPLIED");
    expect(firstPush.json().results[0].serverVersion).toBe(1);

    const duplicatePush = await app.inject({
      method: "POST",
      url: "/api/sync/push",
      headers: { authorization: `Bearer ${main.token}` },
      payload: pushPayload
    });
    expect(duplicatePush.statusCode).toBe(200);
    expect(duplicatePush.json().results[0].status).toBe("DUPLICATE");

    const pull = await app.inject({
      method: "GET",
      url: `/api/sync/pull?companyId=${created.company.id}`,
      headers: { authorization: `Bearer ${main.token}` }
    });
    expect(pull.statusCode).toBe(200);
    expect(pull.json().workers).toHaveLength(1);
    expect(pull.json().workers[0].id).toBe(workerId);

    await app.close();
  });

  it("returns CONFLICT instead of overwriting when base server version is stale", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const created = await createCompany(app, main.token);
    const workerId = "worker_client_002";

    const create = await app.inject({
      method: "POST",
      url: "/api/sync/push",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        mutations: [
          {
            clientMutationId: "mutation_worker_create_002",
            companyId: created.company.id,
            entityType: "workers",
            entityId: workerId,
            operation: "CREATE",
            payload: syncedWorkerPayload({
              id: workerId,
              companyId: created.company.id,
              userId: main.user.id,
              name: "Conflict Worker"
            }),
            baseServerVersion: 0
          }
        ]
      }
    });
    expect(create.statusCode).toBe(200);

    const serverEdit = await app.inject({
      method: "PATCH",
      url: `/api/workers/${workerId}`,
      headers: { authorization: `Bearer ${main.token}` },
      payload: { name: "Edited On Server" }
    });
    expect(serverEdit.statusCode).toBe(200);
    expect(serverEdit.json().serverVersion).toBe(2);

    const staleUpdate = await app.inject({
      method: "POST",
      url: "/api/sync/push",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        mutations: [
          {
            clientMutationId: "mutation_worker_update_stale_002",
            companyId: created.company.id,
            entityType: "workers",
            entityId: workerId,
            operation: "UPDATE",
            payload: syncedWorkerPayload({
              id: workerId,
              companyId: created.company.id,
              userId: main.user.id,
              name: "Offline Edit"
            }),
            baseServerVersion: 1
          }
        ]
      }
    });
    expect(staleUpdate.statusCode).toBe(200);
    expect(staleUpdate.json().results[0].status).toBe("CONFLICT");
    expect(staleUpdate.json().results[0].serverVersion).toBe(2);

    await app.close();
  });

  it("keeps TEAM_LEADER pull and push scoped to assigned workers", async () => {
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
        workerId: ownWorker.json().id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY,
        correctionReason: "补录班组实际出勤"
      }
    });
    await app.inject({
      method: "POST",
      url: "/api/work-logs",
      headers: { authorization: `Bearer ${main.token}` },
      payload: {
        companyId: created.company.id,
        workerId: otherWorker.json().id,
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY,
        correctionReason: "补录班组实际出勤"
      }
    });

    const pull = await app.inject({
      method: "GET",
      url: `/api/sync/pull?companyId=${created.company.id}`,
      headers: { authorization: `Bearer ${leader.token}` }
    });
    expect(pull.statusCode).toBe(200);
    expect(pull.json().workers).toHaveLength(1);
    expect(pull.json().workers[0].id).toBe(ownWorker.json().id);
    expect(pull.json().workLogs).toHaveLength(1);
    expect(pull.json().workLogs[0].workerId).toBe(ownWorker.json().id);

    const illegalPush = await app.inject({
      method: "POST",
      url: "/api/sync/push",
      headers: { authorization: `Bearer ${leader.token}` },
      payload: {
        companyId: created.company.id,
        mutations: [
          {
            clientMutationId: "mutation_leader_illegal_worker",
            companyId: created.company.id,
            entityType: "workers",
            entityId: "worker_illegal_owner",
            operation: "CREATE",
            payload: syncedWorkerPayload({
              id: "worker_illegal_owner",
              companyId: created.company.id,
              userId: leader.user.id,
              name: "Illegal Owner Worker",
              ownerMemberId: otherLeaderMember.id
            }),
            baseServerVersion: 0
          }
        ]
      }
    });
    expect(illegalPush.statusCode).toBe(200);
    expect(illegalPush.json().results[0].status).toBe("FAILED");
    expect(illegalPush.json().results[0].errorCode).toBe("PERMISSION_DENIED");

    await app.close();
  });

  it("requires reason for historical sync and pulls auditable events", async () => {
    const app = await createApiApp({ logger: false });
    const main = await registerUser(app, "13800138000");
    const created = await createCompany(app, main.token);
    const worker = await app.inject({
      method: "POST",
      url: "/api/workers",
      headers: { authorization: "Bearer " + main.token },
      payload: { companyId: created.company.id, name: "Audit Worker" }
    });
    expect(worker.statusCode).toBe(201);
    const workerId = worker.json<{ id: string }>().id;
    const workLogId = "worklog_sync_audit_001";
    const auditMeta = {
      id: "worklog_audit_sync_001",
      batchId: "batch_sync_audit_001",
      reason: "根据现场签字考勤表补录"
    };
    const commonPayload = {
      companyId: created.company.id,
      workerId,
      workDate: "2026-08-12",
      workUnit: WorkUnit.FULL_DAY,
      remark: null,
      createdBy: main.user.id,
      updatedBy: main.user.id,
      createdAt: "2026-08-12T08:00:00.000Z",
      updatedAt: "2026-08-12T08:00:00.000Z",
      deletedAt: null
    };
    const missingReason = await app.inject({
      method: "POST",
      url: "/api/sync/push",
      headers: { authorization: "Bearer " + main.token },
      payload: {
        companyId: created.company.id,
        mutations: [{
          clientMutationId: "mutation_worklog_no_reason_001",
          companyId: created.company.id,
          entityType: "work_logs",
          entityId: "worklog_sync_no_reason_001",
          operation: "CREATE",
          baseServerVersion: 0,
          payload: {
            ...commonPayload,
            id: "worklog_sync_no_reason_001",
            auditEvent: { id: "audit_no_reason_001" }
          }
        }]
      }
    });
    expect(missingReason.statusCode).toBe(200);
    expect(missingReason.json().results[0].status).toBe("FAILED");
    expect(missingReason.json().results[0].errorCode).toBe("CORRECTION_REASON_REQUIRED");

    const pushed = await app.inject({
      method: "POST",
      url: "/api/sync/push",
      headers: { authorization: "Bearer " + main.token },
      payload: {
        companyId: created.company.id,
        mutations: [{
          clientMutationId: "mutation_worklog_audit_001",
          companyId: created.company.id,
          entityType: "work_logs",
          entityId: workLogId,
          operation: "CREATE",
          baseServerVersion: 0,
          payload: {
            ...commonPayload,
            id: workLogId,
            auditEvent: auditMeta
          }
        }]
      }
    });
    expect(pushed.statusCode).toBe(200);
    expect(pushed.json().results[0].status).toBe("APPLIED");

    const pull = await app.inject({
      method: "GET",
      url: "/api/sync/pull?companyId=" + created.company.id,
      headers: { authorization: "Bearer " + main.token }
    });
    const event = pull.json().workLogAuditEvents.find(
      (item: { id: string }) => item.id === auditMeta.id
    );
    expect(event).toMatchObject({
      companyId: created.company.id,
      workLogId,
      batchId: auditMeta.batchId,
      operatorId: main.user.id,
      targetWorkerId: workerId,
      workDate: "2026-08-12",
      operationType: "CREATE",
      beforeValue: null,
      reason: auditMeta.reason
    });

    await app.close();
  });
});
