import {
  Role,
  batchCreateWorkLogsSchema,
  businessDateSchema,
  canCreateWorkLog,
  canDeleteWorkLog,
  canEditWorkLog,
  canViewWorker,
  isHistoricalBusinessDate
} from "@worklog/shared";

import { localWorkerRepository } from "@/features/worker/localWorkerRepository";
import type { LocalWorker, WorkerMutationContext } from "@/features/worker/types";

import { localWorkLogRepository } from "./localWorkLogRepository";
import type {
  BatchWorkLogFormValues,
  BatchWorkLogResult,
  LocalWorkLogAuditListItem,
  LocalWorkLog,
  WorkLogFormValues,
  WorkLogListFilters
} from "./types";

export class DuplicateWorkLogError extends Error {
  constructor(public readonly existingWorkLog: LocalWorkLog) {
    super("该工人在所选日期已经存在记工记录，请编辑已有记录或选择其他日期。");
  }
}

function normalizeText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function normalizeReason(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function requireReason(value: string | undefined, message: string): string {
  const reason = normalizeReason(value);

  if (!reason || reason.length < 5) {
    throw new Error(message);
  }

  return reason;
}

function isBusinessDate(value: string): boolean {
  return businessDateSchema.safeParse(value).success;
}

async function requireVisibleWorker(
  context: WorkerMutationContext,
  workerId: string
): Promise<LocalWorker> {
  const worker = await localWorkerRepository.getWorkerById(workerId);

  if (!worker || worker.deletedAt) {
    throw new Error("工人不存在或已删除");
  }

  if (worker.companyId !== context.companyId) {
    throw new Error("工人不属于当前公司");
  }

  if (!canViewWorker(context.role, worker.ownerMemberId, context.currentMemberId)) {
    throw new Error("当前角色无权查看该工人");
  }

  return worker;
}

async function requireVisibleWorkLog(
  context: WorkerMutationContext,
  workLogId: string
): Promise<{ workLog: LocalWorkLog; worker: LocalWorker }> {
  const workLog = await localWorkLogRepository.getWorkLogById(workLogId);

  if (!workLog || workLog.deletedAt) {
    throw new Error("记工记录不存在或已删除");
  }

  if (workLog.companyId !== context.companyId) {
    throw new Error("记工记录不属于当前公司");
  }

  const worker = await requireVisibleWorker(context, workLog.workerId);

  return { workLog, worker };
}

async function assertNoDuplicate(
  workerId: string,
  workDate: string,
  excludeWorkLogId?: string
): Promise<void> {
  const existing = await localWorkLogRepository.findActiveByWorkerDate(
    workerId,
    workDate,
    excludeWorkLogId
  );

  if (existing) {
    throw new DuplicateWorkLogError(existing);
  }
}

export const workLogService = {
  async listVisibleWorkers(
    context: WorkerMutationContext,
    search?: string
  ): Promise<LocalWorker[]> {
    const filters: { search?: string; ownerMemberId?: string } = {};
    const trimmedSearch = search?.trim();

    if (trimmedSearch) {
      filters.search = trimmedSearch;
    }

    if (context.role === Role.TEAM_LEADER) {
      filters.ownerMemberId = context.currentMemberId;
    }

    const workers = await localWorkerRepository.listWorkers({
      companyId: context.companyId,
      ...filters
    });

    return workers.filter((worker) =>
      canViewWorker(context.role, worker.ownerMemberId, context.currentMemberId)
    );
  },

  async listWorkLogs(
    context: WorkerMutationContext,
    filters: Omit<WorkLogListFilters, "companyId">
  ): Promise<LocalWorkLog[]> {
    const repositoryFilters: WorkLogListFilters = {
      companyId: context.companyId
    };

    if (filters.workerId !== undefined) {
      repositoryFilters.workerId = filters.workerId;
    }

    if (filters.startDate !== undefined) {
      repositoryFilters.startDate = filters.startDate;
    }

    if (filters.endDate !== undefined) {
      repositoryFilters.endDate = filters.endDate;
    }

    const logs = await localWorkLogRepository.listWorkLogs(repositoryFilters);
    const visibleLogs: LocalWorkLog[] = [];

    for (const workLog of logs) {
      const worker = await localWorkerRepository.getWorkerById(workLog.workerId);

      if (
        worker &&
        !worker.deletedAt &&
        canViewWorker(context.role, worker.ownerMemberId, context.currentMemberId)
      ) {
        visibleLogs.push(workLog);
      }
    }

    return visibleLogs;
  },

  async createWorkLog(
    context: WorkerMutationContext,
    values: WorkLogFormValues
  ): Promise<LocalWorkLog> {
    if (!isBusinessDate(values.workDate)) {
      throw new Error("记工日期必须使用 YYYY-MM-DD");
    }
    const correctionReason = normalizeReason(values.correctionReason);

    if (
      isHistoricalBusinessDate(values.workDate) &&
      (!correctionReason || correctionReason.length < 5)
    ) {
      throw new Error("历史日期补记必须填写至少 5 个有效字符的原因");
    }

    const worker = await requireVisibleWorker(context, values.workerId);

    if (!canCreateWorkLog(context.role, worker.ownerMemberId, context.currentMemberId)) {
      throw new Error("当前角色不能为该工人记工");
    }

    await assertNoDuplicate(worker.id, values.workDate);

    return localWorkLogRepository.createWorkLog({
      companyId: context.companyId,
      workerId: worker.id,
      workDate: values.workDate,
      workUnit: values.workUnit,
      remark: normalizeText(values.remark),
      currentUserId: context.currentUserId,
      correctionReason
    });
  },

  async batchCreateWorkLogs(
    context: WorkerMutationContext,
    values: BatchWorkLogFormValues,
    onProgress?: (completed: number, total: number) => void
  ): Promise<BatchWorkLogResult> {
    const parsed = batchCreateWorkLogsSchema.safeParse({
      companyId: context.companyId,
      ...values
    });

    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message ?? "批量记工信息不正确");
    }

    const result: BatchWorkLogResult = {
      created: [],
      skipped: [],
      failed: []
    };
    const batchId =
      "worklogbatch_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
    let completed = 0;
    const total = values.workerIds.length * values.workDates.length;

    for (const workerId of values.workerIds) {
      let worker: LocalWorker | null = null;
      let workerError: string | null = null;
      try {
        worker = await requireVisibleWorker(context, workerId);
        if (!canCreateWorkLog(context.role, worker.ownerMemberId, context.currentMemberId)) {
          workerError = "当前角色不能为该工人记工";
        }
      } catch (error) {
        workerError = error instanceof Error ? error.message : "工人校验失败";
      }

      for (const workDate of values.workDates) {
        try {
          if (workerError || !worker) {
            result.failed.push({
              workerId,
              workerName: worker?.name ?? workerId,
              workDate,
              reason: workerError ?? "工人不可用"
            });
            continue;
          }

          const existing = await localWorkLogRepository.findActiveByWorkerDate(
            worker.id,
            workDate
          );

          if (existing) {
            result.skipped.push({
              workerId: worker.id,
              workerName: worker.name,
              existingWorkLogId: existing.id,
              workDate,
              reason: "该工人该日期已有记录，未覆盖"
            });
            continue;
          }

          result.created.push(
            await localWorkLogRepository.createWorkLog({
              companyId: context.companyId,
              workerId: worker.id,
              workDate,
              workUnit: values.workUnit,
              remark: normalizeText(values.remark),
              currentUserId: context.currentUserId,
              correctionReason: requireReason(
                values.correctionReason,
                "批量记工必须填写原因"
              ),
              batchId
            })
          );
        } catch (error) {
          result.failed.push({
            workerId,
            workerName: worker?.name ?? workerId,
            workDate,
            reason: error instanceof Error ? error.message : "批量记工失败"
          });
        } finally {
          completed += 1;
          onProgress?.(completed, total);
        }
      }
    }

    return result;
  },

  async updateWorkLog(
    context: WorkerMutationContext,
    workLogId: string,
    values: WorkLogFormValues
  ): Promise<LocalWorkLog> {
    if (!isBusinessDate(values.workDate)) {
      throw new Error("记工日期必须使用 YYYY-MM-DD");
    }

    const { workLog, worker } = await requireVisibleWorkLog(context, workLogId);
    const correctionReason = requireReason(
      values.correctionReason,
      "修改记工必须填写至少 5 个有效字符的原因"
    );

    if (!canEditWorkLog(context.role, worker.ownerMemberId, context.currentMemberId)) {
      throw new Error("当前角色不能编辑该记工记录");
    }

    await assertNoDuplicate(worker.id, values.workDate, workLog.id);

    return localWorkLogRepository.updateWorkLog({
      workLog,
      workDate: values.workDate,
      workUnit: values.workUnit,
      remark: normalizeText(values.remark),
      currentUserId: context.currentUserId,
      correctionReason
    });
  },

  async deleteWorkLog(
    context: WorkerMutationContext,
    workLogId: string,
    reason: string
  ): Promise<LocalWorkLog> {
    const { workLog, worker } = await requireVisibleWorkLog(context, workLogId);

    if (!canDeleteWorkLog(context.role, worker.ownerMemberId, context.currentMemberId)) {
      throw new Error("当前角色不能删除该记工记录");
    }

    return localWorkLogRepository.softDeleteWorkLog(
      workLog,
      context.currentUserId,
      requireReason(reason, "删除记工必须填写至少 5 个有效字符的原因")
    );
  },

  async listAuditEvents(
    context: WorkerMutationContext,
    workerId?: string
  ): Promise<LocalWorkLogAuditListItem[]> {
    const visibleWorkers = await this.listVisibleWorkers(context);
    const visibleIds = new Set(
      visibleWorkers
        .filter((worker) => !workerId || worker.id === workerId)
        .map((worker) => worker.id)
    );
    const events = await localWorkLogRepository.listAuditEvents(
      context.companyId,
      workerId
    );

    const workerNameById = new Map(
      visibleWorkers.map((worker) => [worker.id, worker.name])
    );
    return events
      .filter((event) => visibleIds.has(event.targetWorkerId))
      .map((event) => ({
        ...event,
        targetWorkerName: workerNameById.get(event.targetWorkerId) ?? event.targetWorkerId
      }));
  }
};
