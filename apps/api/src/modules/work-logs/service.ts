import {
  canCreateWorkLog,
  canDeleteWorkLog,
  canEditWorkLog,
  canViewWorker,
  type CreateWorkLogInput,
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

    return this.repository
      .listCompanyWorkLogs(repositoryFilter)
      .filter((workLog) => {
        const worker = this.workerRepository.findWorkerById(workLog.workerId);
        return Boolean(
          worker &&
            !worker.deletedAt &&
            canViewWorker(actor.role, worker.ownerMemberId, actor.id)
        );
      })
      .map((workLog) => this.repository.toPublicWorkLog(workLog));
  }

  async createWorkLog(
    currentUser: AuthenticatedUser,
    input: CreateWorkLogInput
  ): Promise<PublicWorkLog> {
    const actor = await this.requireCompanyMember(input.companyId, currentUser.id);
    const worker = this.requireWorker(input.workerId);

    if (worker.companyId !== input.companyId) {
      throw new ApiError(400, "WORKER_COMPANY_MISMATCH", "Worker is not in this company");
    }

    if (!canCreateWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot create work log for this worker");
    }

    this.assertNoDuplicate(worker.id, input.workDate);

    return this.repository.toPublicWorkLog(
      this.repository.createWorkLog({
        companyId: input.companyId,
        workerId: worker.id,
        workDate: input.workDate,
        workUnit: input.workUnit,
        remark: input.remark ?? null,
        currentUserId: currentUser.id
      })
    );
  }

  async getWorkLogDetail(
    currentUser: AuthenticatedUser,
    workLogId: string
  ): Promise<PublicWorkLog> {
    const workLog = this.requireWorkLog(workLogId);
    const { actor } = await this.requireActorForWorkLog(currentUser, workLog);

    if (!canViewWorker(actor.role, this.requireWorker(workLog.workerId).ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot view this work log");
    }

    return this.repository.toPublicWorkLog(workLog);
  }

  async updateWorkLog(
    currentUser: AuthenticatedUser,
    workLogId: string,
    input: UpdateWorkLogInput
  ): Promise<PublicWorkLog> {
    const workLog = this.requireWorkLog(workLogId);
    const { actor, worker } = await this.requireActorForWorkLog(currentUser, workLog);

    if (!canEditWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot edit this work log");
    }

    const nextWorkDate = input.workDate ?? workLog.workDate;
    this.assertNoDuplicate(worker.id, nextWorkDate, workLog.id);

    const updateInput: {
      workDate?: string;
      workUnit?: WorkLogRecord["workUnit"];
      remark?: string | null;
      currentUserId: string;
    } = {
      currentUserId: currentUser.id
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
      this.repository.updateWorkLog(workLog, updateInput)
    );
  }

  async deleteWorkLog(
    currentUser: AuthenticatedUser,
    workLogId: string
  ): Promise<PublicWorkLog> {
    const workLog = this.requireWorkLog(workLogId);
    const { actor, worker } = await this.requireActorForWorkLog(currentUser, workLog);

    if (!canDeleteWorkLog(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot delete this work log");
    }

    return this.repository.toPublicWorkLog(
      this.repository.softDeleteWorkLog(workLog, currentUser.id)
    );
  }

  private assertNoDuplicate(
    workerId: string,
    workDate: string,
    excludeWorkLogId?: string
  ): void {
    const duplicate = this.repository.findActiveByWorkerDate(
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
    const worker = this.requireWorker(workLog.workerId);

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

  private requireWorker(workerId: string): WorkerRecord {
    const worker = this.workerRepository.findWorkerById(workerId);

    if (!worker || worker.deletedAt) {
      throw new ApiError(404, "WORKER_NOT_FOUND", "Worker does not exist or has been deleted");
    }

    return worker;
  }

  private requireWorkLog(workLogId: string): WorkLogRecord {
    const workLog = this.repository.findWorkLogById(workLogId);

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
