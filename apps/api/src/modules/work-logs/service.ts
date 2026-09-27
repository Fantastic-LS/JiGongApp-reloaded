import { randomUUID } from "node:crypto";

import {
  canCreateWorkLog,
  canDeleteWorkLog,
  canEditWorkLog,
  canViewWorker,
  isHistoricalBusinessDate,
  type BatchCreateWorkLogsInput,
  type CreateWorkLogInput,
  type WorkLogAuditListFilterInput,
  type UpdateWorkLogInput,
  type WorkLogListFilterInput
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
  type WorkerRecord,
  type WorkersRepository
} from "../workers/repository.js";
import {
  workLogsRepository,
  type PublicWorkLog,
  type WorkLogRecord,
  type WorkLogsRepository
} from "./repository.js";

export class WorkLogsService {
  constructor(
    private readonly repository: WorkLogsRepository,
    private readonly workerRepository: WorkersRepository,
    private readonly companyRepository: CompanyRepository
  ) {}

  async getStatus() {
    return {
      module: "work-logs",
      path: "/api/work-logs",
      description:
        "Single-worker work logging, historical entry, edit, delete, and duplicate protection module.",
      status: "implemented" as const,
      endpoints: [
        "GET /api/work-logs",
        "GET /api/work-logs/list?companyId=...",
        "POST /api/work-logs",
        "POST /api/work-logs/batch",
        "GET /api/work-logs/audit",
        "GET /api/work-logs/:workLogId",
        "PATCH /api/work-logs/:workLogId",
        "DELETE /api/work-logs/:workLogId"
      ]
    };
  }

  async listWorkLogs(
    currentUser: AuthenticatedUser,
    filter: WorkLogListFilterInput
  ): Promise<PublicWorkLog[]> {
    const actor = await this.requireCompanyMember(filter.companyId, currentUser.id);
    const repositoryFilter: {
      companyId: string;
      workerId?: string;
      startDate?: string;
      endDate?: string;
    } = {
      companyId: filter.companyId
    };

    if (filter.workerId !== undefined) {
      repositoryFilter.workerId = filter.workerId;
    }

    if (filter.startDate !== undefined) {
      repositoryFilter.startDate = filter.startDate;
    }

    if (filter.endDate !== undefined) {
      repositoryFilter.endDate = filter.endDate;
    }

    const workLogs = await this.repository.listCompanyWorkLogs(repositoryFilter);
    const visible: PublicWorkLog[] = [];

    for (const workLog of workLogs) {
      const worker = await this.workerRepository.findWorkerById(workLog.workerId);

      if (
        worker &&
        !worker.deletedAt &&
        canViewWorker(actor.role, worker.ownerMemberId, actor.id)
      ) {
        visible.push(this.repository.toPublicWorkLog(workLog));
      }
    }

    return visible;
  }

  async createWorkLog(
    currentUser: AuthenticatedUser,
    input: CreateWorkLogInput
  ): Promise<PublicWorkLog> {
    const reason = input.correctionReason?.trim() || null;
    if (isHistoricalBusinessDate(input.workDate) && (!reason || reason.length < 5)) {
      throw new ApiError(
        400,
        "CORRECTION_REASON_REQUIRED",
        "Historical work logs require a correction reason of at least 5 characters"
      );
    }
    const actor = await this.requireCompanyMember(input.companyId, currentUser.id);
    const worker = await this.requireWorker(input.workerId);

    if (worker.companyId !== input.companyId) {
      throw new ApiError(400, "WORKER_COMPANY_MISMATCH", "Worker is not in this company");
    }

    if (!canCreateWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot create work log for this worker");
    }

    await this.assertNoDuplicate(worker.id, input.workDate);

    return this.repository.toPublicWorkLog(
      await this.repository.createWorkLog({
        companyId: input.companyId,
        workerId: worker.id,
        workDate: input.workDate,
        workUnit: input.workUnit,
        remark: input.remark ?? null,
        currentUserId: currentUser.id,
        correctionReason: reason
      })
    );
  }

  async createBatchWorkLogs(
    currentUser: AuthenticatedUser,
    input: BatchCreateWorkLogsInput
  ) {
    const reason = input.correctionReason.trim();
    if (reason.length < 5) {
      throw new ApiError(
        400,
        "CORRECTION_REASON_REQUIRED",
        "Batch work logs require a correction reason of at least 5 characters"
      );
    }
    const actor = await this.requireCompanyMember(input.companyId, currentUser.id);
    const batchId = randomUUID();
    const workers = await Promise.all(
      input.workerIds.map(async (workerId) => {
        try {
          const worker = await this.requireWorker(workerId);
          if (worker.companyId !== input.companyId) {
            throw new ApiError(
              400,
              "WORKER_COMPANY_MISMATCH",
              "Worker is not in this company"
            );
          }
          if (!canCreateWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
            throw new ApiError(
              403,
              "PERMISSION_DENIED",
              "Cannot create work log for this worker"
            );
          }
          return { worker, error: null as string | null };
        } catch (error) {
          return {
            worker: null,
            error: error instanceof Error ? error.message : "Worker validation failed"
          };
        }
      })
    );
    const created: Array<{
      workerId: string;
      workerName: string;
      workDate: string;
      workLog: PublicWorkLog;
    }> = [];
    const skipped: Array<{
      workerId: string;
      workerName: string;
      workDate: string;
      existingWorkLogId: string;
      reason: string;
    }> = [];
    const failed: Array<{
      workerId: string;
      workerName: string;
      workDate: string;
      reason: string;
    }> = [];

    for (let workerIndex = 0; workerIndex < input.workerIds.length; workerIndex += 1) {
      const workerId = input.workerIds[workerIndex]!;
      const check = workers[workerIndex]!;
      for (const workDate of input.workDates) {
        if (!check.worker || check.error) {
          failed.push({
            workerId,
            workerName: check.worker?.name ?? workerId,
            workDate,
            reason: check.error ?? "Worker is unavailable"
          });
          continue;
        }

        try {
          const duplicate = await this.repository.findActiveByWorkerDate(
            check.worker.id,
            workDate
          );
          if (duplicate) {
            skipped.push({
              workerId: check.worker.id,
              workerName: check.worker.name,
              workDate,
              existingWorkLogId: duplicate.id,
              reason: "A work log already exists for this worker and date; existing data was preserved"
            });
            continue;
          }

          const workLog = await this.repository.createWorkLog({
            companyId: input.companyId,
            workerId: check.worker.id,
            workDate,
            workUnit: input.workUnit,
            remark: input.remark ?? null,
            currentUserId: currentUser.id,
            correctionReason: reason,
            batchId
          });
          created.push({
            workerId: check.worker.id,
            workerName: check.worker.name,
            workDate,
            workLog: this.repository.toPublicWorkLog(workLog)
          });
        } catch (error) {
          failed.push({
            workerId: check.worker.id,
            workerName: check.worker.name,
            workDate,
            reason:
              error instanceof Error
                ? error.message
                : "The work log could not be saved"
          });
        }
      }
    }

    return { batchId, created, skipped, failed };
  }

  async listAuditEvents(
    currentUser: AuthenticatedUser,
    filter: WorkLogAuditListFilterInput
  ) {
    const actor = await this.requireCompanyMember(filter.companyId, currentUser.id);
    const workers = await this.workerRepository.listCompanyWorkers(filter.companyId);
    const visibleWorkerIds = workers
      .filter((worker) => !worker.deletedAt)
      .filter((worker) =>
        canViewWorker(actor.role, worker.ownerMemberId, actor.id)
      )
      .map((worker) => worker.id);

    if (filter.workerId && !visibleWorkerIds.includes(filter.workerId)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot view audit events for this worker");
    }
    const events = await this.repository.listWorkLogAuditEvents(
      filter.companyId,
      filter.workerId
    );

    return events
      .filter((event) => visibleWorkerIds.includes(event.targetWorkerId))
      .map((event) => this.repository.toPublicWorkLogAuditEvent(event));
  }

  async getWorkLogDetail(
    currentUser: AuthenticatedUser,
    workLogId: string
  ): Promise<PublicWorkLog> {
    const workLog = await this.requireWorkLog(workLogId);
    const { actor } = await this.requireActorForWorkLog(currentUser, workLog);

    const worker = await this.requireWorker(workLog.workerId);

    if (!canViewWorker(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot view this work log");
    }

    return this.repository.toPublicWorkLog(workLog);
  }

  async updateWorkLog(
    currentUser: AuthenticatedUser,
    workLogId: string,
    input: UpdateWorkLogInput
  ): Promise<PublicWorkLog> {
    const reason = input.correctionReason?.trim();
    if (!reason || reason.length < 5) {
      throw new ApiError(
        400,
        "CORRECTION_REASON_REQUIRED",
        "Editing a work log requires a correction reason of at least 5 characters"
      );
    }
    const workLog = await this.requireWorkLog(workLogId);
    const { actor, worker } = await this.requireActorForWorkLog(currentUser, workLog);

    if (!canEditWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot edit this work log");
    }

    const nextWorkDate = input.workDate ?? workLog.workDate;
    await this.assertNoDuplicate(worker.id, nextWorkDate, workLog.id);

    const updateInput: {
      workDate?: string;
      workUnit?: WorkLogRecord["workUnit"];
      remark?: string | null;
      currentUserId: string;
      correctionReason: string;
    } = {
      currentUserId: currentUser.id,
      correctionReason: reason
    };

    if (input.workDate !== undefined) {
      updateInput.workDate = input.workDate;
    }

    if (input.workUnit !== undefined) {
      updateInput.workUnit = input.workUnit;
    }

    if (input.remark !== undefined) {
      updateInput.remark = input.remark;
    }

    return this.repository.toPublicWorkLog(
      await this.repository.updateWorkLog(workLog, updateInput)
    );
  }

  async deleteWorkLog(
    currentUser: AuthenticatedUser,
    workLogId: string,
    correctionReason: string
  ): Promise<PublicWorkLog> {
    const reason = correctionReason.trim();
    if (reason.length < 5) {
      throw new ApiError(
        400,
        "CORRECTION_REASON_REQUIRED",
        "Deleting a work log requires a correction reason of at least 5 characters"
      );
    }
    const workLog = await this.requireWorkLog(workLogId);
    const { actor, worker } = await this.requireActorForWorkLog(currentUser, workLog);

    if (!canDeleteWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot delete this work log");
    }

    return this.repository.toPublicWorkLog(
      await this.repository.softDeleteWorkLog(workLog, currentUser.id, reason)
    );
  }

  private async assertNoDuplicate(
    workerId: string,
    workDate: string,
    excludeWorkLogId?: string
  ): Promise<void> {
    const duplicate = await this.repository.findActiveByWorkerDate(
      workerId,
      workDate,
      excludeWorkLogId
    );

    if (duplicate) {
      throw new ApiError(
        409,
        "WORK_LOG_DUPLICATE",
        "A work log already exists for this worker and date"
      );
    }
  }

  private async requireActorForWorkLog(
    currentUser: AuthenticatedUser,
    workLog: WorkLogRecord
  ): Promise<{ actor: CompanyMemberRecord; worker: WorkerRecord }> {
    const actor = await this.requireCompanyMember(workLog.companyId, currentUser.id);
    const worker = await this.requireWorker(workLog.workerId);

    return { actor, worker };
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
        "Cannot access work logs in this company"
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

  private async requireWorkLog(workLogId: string): Promise<WorkLogRecord> {
    const workLog = await this.repository.findWorkLogById(workLogId);

    if (!workLog || workLog.deletedAt) {
      throw new ApiError(
        404,
        "WORK_LOG_NOT_FOUND",
        "Work log does not exist or has been deleted"
      );
    }

    return workLog;
  }
}

export const workLogsService = new WorkLogsService(
  workLogsRepository,
  workersRepository,
  companiesRepository
);
