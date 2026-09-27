import { randomUUID } from "node:crypto";

import {
  Role,
  WorkUnit,
  canAssignWorker,
  canCreateWorker,
  canCreateWorkLog,
  canDeleteWorker,
  canDeleteWorkLog,
  canEditWorker,
  canEditWorkLog,
  canViewWorker,
  isHistoricalBusinessDate,
  syncPushResponseSchema,
  type SyncMutationInput,
  type SyncMutationResultInput,
  type SyncPullQueryInput,
  type SyncPushRequestInput,
  type SyncPushResponseInput,
  type WorkLogAuditSyncMetaInput
} from "@worklog/shared";

import { ApiError } from "../_shared/apiErrors.js";
import type { AuthenticatedUser } from "../auth/service.js";
import {
  companiesRepository,
  type CompanyMemberRecord,
  type CompanyRepository
} from "../companies/repository.js";
import {
  workersRepository,
  type PublicWorker,
  type WorkerRecord,
  type WorkersRepository
} from "../workers/repository.js";
import {
  workLogsRepository,
  type PublicWorkLogAuditEvent,
  type PublicWorkLog,
  type WorkLogsRepository
} from "../work-logs/repository.js";
import { syncRepository, type SyncRepository } from "./repository.js";

type SyncPullResponse = {
  workers: PublicWorker[];
  workLogs: PublicWorkLog[];
  workLogAuditEvents: PublicWorkLogAuditEvent[];
  serverTime: string;
  nextCursor: string;
};

type LocalWorkerPayload = {
  id: string;
  companyId: string;
  name: string;
  phone: string | null;
  ownerMemberId: string | null;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

function readRequiredString(
  payload: Record<string, unknown>,
  fieldName: string
): string {
  const value = payload[fieldName];

  if (typeof value !== "string" || value.length === 0) {
    throw new ApiError(
      400,
      "SYNC_PAYLOAD_INVALID",
      `${fieldName} must be a non-empty string`
    );
  }

  return value;
}

function readNullableString(
  payload: Record<string, unknown>,
  fieldName: string
): string | null {
  const value = payload[fieldName];

  if (value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new ApiError(
      400,
      "SYNC_PAYLOAD_INVALID",
      `${fieldName} must be a string or null`
    );
  }

  return value;
}

function readWorkUnit(
  payload: Record<string, unknown>,
  fieldName: string
): WorkUnit {
  const value = readRequiredString(payload, fieldName);

  if (
    value !== WorkUnit.HALF_DAY &&
    value !== WorkUnit.FULL_DAY &&
    value !== WorkUnit.OVERTIME_HALF_DAY
  ) {
    throw new ApiError(
      400,
      "SYNC_PAYLOAD_INVALID",
      `${fieldName} must be a valid work unit`
    );
  }

  return value;
}

function parseBusinessDate(value: string, fieldName: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(
      400,
      "SYNC_PAYLOAD_INVALID",
      `${fieldName} must use YYYY-MM-DD`
    );
  }

  return value;
}

function parseLocalWorkerPayload(
  payload: Record<string, unknown>
): LocalWorkerPayload {
  return {
    id: readRequiredString(payload, "id"),
    companyId: readRequiredString(payload, "companyId"),
    name: readRequiredString(payload, "name"),
    phone: readNullableString(payload, "phone"),
    ownerMemberId: readNullableString(payload, "ownerMemberId"),
    remark: readNullableString(payload, "remark"),
    createdBy: readRequiredString(payload, "createdBy"),
    updatedBy: readRequiredString(payload, "updatedBy"),
    createdAt: readRequiredString(payload, "createdAt"),
    updatedAt: readRequiredString(payload, "updatedAt"),
    deletedAt: readNullableString(payload, "deletedAt")
  };
}

function parseLocalWorkLogPayload(
  payload: Record<string, unknown>
): LocalWorkLogPayload {
  const auditValue = payload.auditEvent;
  let auditEvent: WorkLogAuditSyncMetaInput | undefined;
  if (auditValue && typeof auditValue === "object" && !Array.isArray(auditValue)) {
    const record = auditValue as Record<string, unknown>;
    if (typeof record.id !== "string" || record.id.length === 0) {
      throw new ApiError(400, "SYNC_PAYLOAD_INVALID", "auditEvent.id is required");
    }
    if (
      record.batchId !== undefined &&
      record.batchId !== null &&
      typeof record.batchId !== "string"
    ) {
      throw new ApiError(400, "SYNC_PAYLOAD_INVALID", "auditEvent.batchId must be a string or null");
    }
    if (
      record.reason !== undefined &&
      record.reason !== null &&
      typeof record.reason !== "string"
    ) {
      throw new ApiError(400, "SYNC_PAYLOAD_INVALID", "auditEvent.reason must be a string or null");
    }
    auditEvent = {
      id: record.id,
      batchId: (record.batchId as string | null | undefined) ?? null,
      reason: (record.reason as string | null | undefined) ?? null
    };
  }

  return {
    id: readRequiredString(payload, "id"),
    companyId: readRequiredString(payload, "companyId"),
    workerId: readRequiredString(payload, "workerId"),
    workDate: parseBusinessDate(readRequiredString(payload, "workDate"), "workDate"),
    workUnit: readWorkUnit(payload, "workUnit"),
    remark: readNullableString(payload, "remark"),
    createdBy: readRequiredString(payload, "createdBy"),
    updatedBy: readRequiredString(payload, "updatedBy"),
    createdAt: readRequiredString(payload, "createdAt"),
    updatedAt: readRequiredString(payload, "updatedAt"),
    deletedAt: readNullableString(payload, "deletedAt"),
    auditEvent
  };
}

type LocalWorkLogPayload = {
  id: string;
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  auditEvent?: WorkLogAuditSyncMetaInput | undefined;
};

function parseIsoDate(value: string, fieldName: string): Date {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "VALIDATION_ERROR", `${fieldName} must be an ISO date`);
  }

  return date;
}

function parseOptionalSince(value: string | undefined): Date | undefined {
  if (!value) {
    return undefined;
  }

  return parseIsoDate(value, "since");
}

function failedResult(
  mutation: SyncMutationInput,
  errorCode: string,
  errorMessage: string,
  serverVersion: number | null = null,
  serverRecord: Record<string, unknown> | null = null
): SyncMutationResultInput {
  const result: SyncMutationResultInput = {
    clientMutationId: mutation.clientMutationId,
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    status: "FAILED",
    serverVersion,
    errorCode,
    errorMessage
  };

  if (serverRecord) {
    result.serverRecord = serverRecord;
  }

  return result;
}

function conflictResult(
  mutation: SyncMutationInput,
  serverVersion: number,
  serverRecord: Record<string, unknown>
): SyncMutationResultInput {
  return {
    clientMutationId: mutation.clientMutationId,
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    status: "CONFLICT",
    serverVersion,
    serverRecord,
    errorCode: "SYNC_CONFLICT",
    errorMessage: "Server record changed since the local base version"
  };
}

function appliedResult(
  mutation: SyncMutationInput,
  serverVersion: number,
  serverRecord: Record<string, unknown>,
  status: "APPLIED" | "DUPLICATE" = "APPLIED"
): SyncMutationResultInput {
  return {
    clientMutationId: mutation.clientMutationId,
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    status,
    serverVersion,
    serverRecord
  };
}

export class SyncService {
  constructor(
    private readonly repository: SyncRepository,
    private readonly companyRepository: CompanyRepository,
    private readonly workerRepository: WorkersRepository,
    private readonly workLogRepository: WorkLogsRepository
  ) {}

  async getStatus() {
    return {
      module: "sync",
      path: "/api/sync",
      description:
        "Local-first sync push, pull, idempotent mutation handling, and conservative conflict detection.",
      status: "implemented" as const,
      endpoints: [
        "GET /api/sync",
        "POST /api/sync/push",
        "GET /api/sync/pull?companyId=...&since=..."
      ]
    };
  }

  async push(
    currentUser: AuthenticatedUser,
    input: SyncPushRequestInput
  ): Promise<SyncPushResponseInput> {
    await this.requireCompanyMember(input.companyId, currentUser.id);

    const serverTime = new Date().toISOString();
    const results: SyncMutationResultInput[] = [];

    for (const mutation of input.mutations) {
      const existing = await this.repository.getProcessedResult(mutation.clientMutationId);

      if (existing) {
        const duplicateResult: SyncMutationResultInput = {
          clientMutationId: existing.clientMutationId,
          entityType: existing.entityType,
          entityId: existing.entityId,
          status: existing.status === "APPLIED" ? "DUPLICATE" : existing.status,
          serverVersion: existing.serverVersion
        };

        if (existing.serverRecord) {
          duplicateResult.serverRecord = existing.serverRecord;
        }

        if (existing.errorCode) {
          duplicateResult.errorCode = existing.errorCode;
        }

        if (existing.errorMessage) {
          duplicateResult.errorMessage = existing.errorMessage;
        }

        results.push(duplicateResult);
        continue;
      }

      const result = await this.applyMutation(currentUser, mutation);
      await this.repository.rememberResult({
        currentUserId: currentUser.id,
        mutation,
        result,
        serverTime
      });
      results.push(result);
    }

    return syncPushResponseSchema.parse({
      results,
      serverTime
    });
  }

  async pull(
    currentUser: AuthenticatedUser,
    query: SyncPullQueryInput
  ): Promise<SyncPullResponse> {
    const actor = await this.requireCompanyMember(query.companyId, currentUser.id);
    const since = parseOptionalSince(query.since);
    const allWorkers = await this.workerRepository.listCompanyWorkersForSync(query.companyId);
    const visibleWorkers = (await this.workerRepository.listCompanyWorkersForSync(query.companyId, since))
      .filter((worker) => canViewWorker(actor.role, worker.ownerMemberId, actor.id))
      .map((worker) => this.workerRepository.toPublicWorker(worker));
    const visibleWorkerIds = allWorkers
      .filter((worker) => canViewWorker(actor.role, worker.ownerMemberId, actor.id))
      .map((worker) => worker.id);
    const workerById = new Map(allWorkers.map((worker) => [worker.id, worker]));
    const workLogs: PublicWorkLog[] = [];

    for (const workLog of await this.workLogRepository.listCompanyWorkLogsForSync(
      query.companyId,
      since
    )) {
      const worker = workerById.get(workLog.workerId);

      if (worker && canViewWorker(actor.role, worker.ownerMemberId, actor.id)) {
        workLogs.push(this.workLogRepository.toPublicWorkLog(workLog));
      }
    }
    const workLogAuditEvents =
      await this.workLogRepository.listCompanyWorkLogAuditEvents(
        query.companyId,
        since,
        visibleWorkerIds
      );
    const serverTime = new Date().toISOString();

    return {
      workers: visibleWorkers,
      workLogs,
      workLogAuditEvents: workLogAuditEvents.map((event) =>
        this.workLogRepository.toPublicWorkLogAuditEvent(event)
      ),
      serverTime,
      nextCursor: serverTime
    };
  }

  private async applyMutation(
    currentUser: AuthenticatedUser,
    mutation: SyncMutationInput
  ): Promise<SyncMutationResultInput> {
    try {
      if (mutation.entityType === "workers") {
        return await this.applyWorkerMutation(currentUser, mutation);
      }

      return await this.applyWorkLogMutation(currentUser, mutation);
    } catch (error) {
      if (error instanceof ApiError) {
        return failedResult(mutation, error.code, error.message);
      }

      return failedResult(
        mutation,
        "SYNC_MUTATION_FAILED",
        error instanceof Error ? error.message : "Sync mutation failed"
      );
    }
  }

  private async applyWorkerMutation(
    currentUser: AuthenticatedUser,
    mutation: SyncMutationInput
  ): Promise<SyncMutationResultInput> {
    const payload = parseLocalWorkerPayload(mutation.payload);

    if (payload.id !== mutation.entityId || payload.companyId !== mutation.companyId) {
      throw new ApiError(400, "SYNC_PAYLOAD_MISMATCH", "Worker payload does not match mutation");
    }

    const actor = await this.requireCompanyMember(mutation.companyId, currentUser.id);
    const existing = await this.workerRepository.findWorkerById(mutation.entityId);

    if (mutation.operation === "CREATE") {
      if (existing) {
        return conflictResult(
          mutation,
          existing.serverVersion,
          this.workerRepository.toPublicWorker(existing)
        );
      }

      this.assertCanCreateSyncedWorker(actor, payload.ownerMemberId);
      await this.assertValidOwner(mutation.companyId, payload.ownerMemberId);

      const worker = await this.workerRepository.createWorkerFromSync({
        id: mutation.entityId,
        companyId: mutation.companyId,
        name: payload.name,
        phone: payload.phone,
        ownerMemberId: payload.ownerMemberId,
        remark: payload.remark,
        createdBy: currentUser.id,
        updatedBy: currentUser.id,
        createdAt: parseIsoDate(payload.createdAt, "createdAt"),
        updatedAt: parseIsoDate(payload.updatedAt, "updatedAt"),
        deletedAt: payload.deletedAt
          ? parseIsoDate(payload.deletedAt, "deletedAt")
          : null
      });

      return appliedResult(
        mutation,
        worker.serverVersion,
        this.workerRepository.toPublicWorker(worker)
      );
    }

    if (!existing) {
      throw new ApiError(404, "WORKER_NOT_FOUND", "Worker does not exist");
    }

    if (!this.isBaseVersionCurrent(existing.serverVersion, mutation.baseServerVersion)) {
      return conflictResult(
        mutation,
        existing.serverVersion,
        this.workerRepository.toPublicWorker(existing)
      );
    }

    if (mutation.operation === "DELETE") {
      if (!canDeleteWorker(actor.role)) {
        throw new ApiError(403, "PERMISSION_DENIED", "Cannot delete workers");
      }

      const worker = await this.workerRepository.updateWorkerFromSync(existing, {
        deletedAt: new Date(),
        updatedBy: currentUser.id
      });

      return appliedResult(
        mutation,
        worker.serverVersion,
        this.workerRepository.toPublicWorker(worker)
      );
    }

    if (!canEditWorker(actor.role, existing.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot edit this worker");
    }

    if (payload.ownerMemberId !== existing.ownerMemberId) {
      if (!canAssignWorker(actor.role)) {
        throw new ApiError(403, "PERMISSION_DENIED", "Cannot change worker owner");
      }

      await this.assertValidOwner(mutation.companyId, payload.ownerMemberId);
    }

    const worker = await this.workerRepository.updateWorkerFromSync(existing, {
      name: payload.name,
      phone: payload.phone,
      ownerMemberId: payload.ownerMemberId,
      remark: payload.remark,
      updatedBy: currentUser.id
    });

    return appliedResult(
      mutation,
      worker.serverVersion,
      this.workerRepository.toPublicWorker(worker)
    );
  }

  private async applyWorkLogMutation(
    currentUser: AuthenticatedUser,
    mutation: SyncMutationInput
  ): Promise<SyncMutationResultInput> {
    const payload = parseLocalWorkLogPayload(mutation.payload);

    if (payload.id !== mutation.entityId || payload.companyId !== mutation.companyId) {
      throw new ApiError(400, "SYNC_PAYLOAD_MISMATCH", "Work log payload does not match mutation");
    }

    const actor = await this.requireCompanyMember(mutation.companyId, currentUser.id);
    const existing = await this.workLogRepository.findWorkLogById(mutation.entityId);
    const worker = await this.requireWorker(payload.workerId);

    if (worker.companyId !== mutation.companyId) {
      throw new ApiError(400, "WORKER_COMPANY_MISMATCH", "Worker is not in this company");
    }

    if (mutation.operation === "CREATE") {
      if (existing) {
        return conflictResult(
          mutation,
          existing.serverVersion,
          this.workLogRepository.toPublicWorkLog(existing)
        );
      }

      if (!canCreateWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
        throw new ApiError(403, "PERMISSION_DENIED", "Cannot create work log for this worker");
      }
      const reason = payload.auditEvent?.reason?.trim() ?? "";
      if (isHistoricalBusinessDate(payload.workDate) && reason.length < 5) {
        throw new ApiError(
          400,
          "CORRECTION_REASON_REQUIRED",
          "Historical work logs require a correction reason of at least 5 characters"
        );
      }

      const duplicate = await this.workLogRepository.findActiveByWorkerDate(
        worker.id,
        payload.workDate
      );

      if (duplicate) {
        return conflictResult(
          mutation,
          duplicate.serverVersion,
          this.workLogRepository.toPublicWorkLog(duplicate)
        );
      }

      const workLog = await this.workLogRepository.createWorkLogFromSync({
        id: mutation.entityId,
        companyId: mutation.companyId,
        workerId: worker.id,
        workDate: payload.workDate,
        workUnit: payload.workUnit,
        remark: payload.remark,
        createdBy: currentUser.id,
        updatedBy: currentUser.id,
        createdAt: parseIsoDate(payload.createdAt, "createdAt"),
        updatedAt: parseIsoDate(payload.updatedAt, "updatedAt"),
        deletedAt: payload.deletedAt
          ? parseIsoDate(payload.deletedAt, "deletedAt")
          : null,
        auditEvent: payload.auditEvent ?? {
          id: randomUUID(),
          batchId: null,
          reason: null
        }
      });

      return appliedResult(
        mutation,
        workLog.serverVersion,
        this.workLogRepository.toPublicWorkLog(workLog)
      );
    }

    if (!existing) {
      throw new ApiError(404, "WORK_LOG_NOT_FOUND", "Work log does not exist");
    }

    if (!this.isBaseVersionCurrent(existing.serverVersion, mutation.baseServerVersion)) {
      return conflictResult(
        mutation,
        existing.serverVersion,
        this.workLogRepository.toPublicWorkLog(existing)
      );
    }

    if (mutation.operation === "DELETE") {
      if (!canDeleteWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
        throw new ApiError(403, "PERMISSION_DENIED", "Cannot delete this work log");
      }
      if ((payload.auditEvent?.reason?.trim().length ?? 0) < 5) {
        throw new ApiError(
          400,
          "CORRECTION_REASON_REQUIRED",
          "Deleting a work log requires a correction reason of at least 5 characters"
        );
      }

      const workLog = await this.workLogRepository.updateWorkLogFromSync(existing, {
        deletedAt: new Date(),
        updatedBy: currentUser.id,
        auditEvent: payload.auditEvent ?? { id: randomUUID(), reason: null, batchId: null }
      });

      return appliedResult(
        mutation,
        workLog.serverVersion,
        this.workLogRepository.toPublicWorkLog(workLog)
      );
    }

    if (!canEditWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot edit this work log");
    }
    if ((payload.auditEvent?.reason?.trim().length ?? 0) < 5) {
      throw new ApiError(
        400,
        "CORRECTION_REASON_REQUIRED",
        "Editing a work log requires a correction reason of at least 5 characters"
      );
    }

    const duplicate = await this.workLogRepository.findActiveByWorkerDate(
      worker.id,
      payload.workDate,
      existing.id
    );

    if (duplicate) {
      return conflictResult(
        mutation,
        duplicate.serverVersion,
        this.workLogRepository.toPublicWorkLog(duplicate)
      );
    }

    const workLog = await this.workLogRepository.updateWorkLogFromSync(existing, {
      workDate: payload.workDate,
      workUnit: payload.workUnit,
      remark: payload.remark,
      updatedBy: currentUser.id,
      auditEvent: payload.auditEvent ?? { id: randomUUID(), reason: null, batchId: null }
    });

    return appliedResult(
      mutation,
      workLog.serverVersion,
      this.workLogRepository.toPublicWorkLog(workLog)
    );
  }

  private isBaseVersionCurrent(
    serverVersion: number,
    baseServerVersion: number | null | undefined
  ): boolean {
    return serverVersion === (baseServerVersion ?? 0);
  }

  private assertCanCreateSyncedWorker(
    actor: CompanyMemberRecord,
    ownerMemberId: string | null
  ): void {
    if (actor.role === Role.DEPUTY_BOSS && ownerMemberId) {
      throw new ApiError(
        403,
        "PERMISSION_DENIED",
        "Deputy boss cannot assign worker owner"
      );
    }

    if (!canCreateWorker(actor.role, ownerMemberId, actor.id)) {
      throw new ApiError(
        403,
        "PERMISSION_DENIED",
        "Current role cannot create a worker with this owner"
      );
    }
  }

  private async assertValidOwner(
    companyId: string,
    ownerMemberId: string | null
  ): Promise<void> {
    if (!ownerMemberId) {
      return;
    }

    const owner = await this.companyRepository.findMemberById(ownerMemberId);

    if (!owner || owner.removedAt || owner.companyId !== companyId) {
      throw new ApiError(
        400,
        "INVALID_OWNER_MEMBER",
        "Worker owner member does not exist"
      );
    }

    if (owner.role !== Role.TEAM_LEADER) {
      throw new ApiError(
        400,
        "INVALID_OWNER_MEMBER",
        "Worker owner must be a team leader"
      );
    }
  }

  private async requireCompanyMember(
    companyId: string,
    userId: string
  ): Promise<CompanyMemberRecord> {
    const member = await this.companyRepository.findActiveMember(companyId, userId);

    if (!member) {
      throw new ApiError(
        403,
        "COMPANY_ACCESS_DENIED",
        "Cannot access sync data in this company"
      );
    }

    return member;
  }

  private async requireWorker(workerId: string): Promise<WorkerRecord> {
    const worker = await this.workerRepository.findWorkerById(workerId);

    if (!worker || worker.deletedAt) {
      throw new ApiError(404, "WORKER_NOT_FOUND", "Worker does not exist or has been deleted");
    }

    return worker;
  }
}

export const syncService = new SyncService(
  syncRepository,
  companiesRepository,
  workersRepository,
  workLogsRepository
);
