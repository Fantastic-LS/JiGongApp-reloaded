import {
  Role,
  canCreateWorkLog,
  canDeleteWorkLog,
  canEditWorkLog,
  canViewWorker
} from "@worklog/shared";

import { localWorkerRepository } from "@/features/worker/localWorkerRepository";
import type { LocalWorker, WorkerMutationContext } from "@/features/worker/types";

import { localWorkLogRepository } from "./localWorkLogRepository";
import type {
  BatchWorkLogFormValues,
  BatchWorkLogResult,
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

function isBusinessDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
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
      currentUserId: context.currentUserId
    });
  },

  async batchCreateWorkLogs(
    context: WorkerMutationContext,
    values: BatchWorkLogFormValues,
    onProgress?: (completed: number, total: number) => void
  ): Promise<BatchWorkLogResult> {
    if (!isBusinessDate(values.workDate)) {
      throw new Error("记工日期必须使用 YYYY-MM-DD");
    }

    if (values.workerIds.length === 0) {
      throw new Error("请至少选择一个工人");
    }

    const result: BatchWorkLogResult = {
      created: [],
      skipped: [],
      failed: []
    };
    let completed = 0;

    for (const workerId of values.workerIds) {
      try {
        const worker = await requireVisibleWorker(context, workerId);

        if (!canCreateWorkLog(context.role, worker.ownerMemberId, context.currentMemberId)) {
          result.failed.push({
            workerId,
            workerName: worker.name,
            reason: "当前角色不能为该工人记工"
          });
          continue;
        }

        const existing = await localWorkLogRepository.findActiveByWorkerDate(
          worker.id,
          values.workDate
        );

        if (existing) {
          result.skipped.push({
            workerId: worker.id,
            workerName: worker.name,
            existingWorkLogId: existing.id,
            workDate: existing.workDate
          });
          continue;
        }

        result.created.push(
          await localWorkLogRepository.createWorkLog({
            companyId: context.companyId,
            workerId: worker.id,
            workDate: values.workDate,
            workUnit: values.workUnit,
            remark: normalizeText(values.remark),
            currentUserId: context.currentUserId
          })
        );
      } catch (error) {
        result.failed.push({
          workerId,
          workerName: workerId,
          reason: error instanceof Error ? error.message : "批量记工失败"
        });
      } finally {
        completed += 1;
        onProgress?.(completed, values.workerIds.length);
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

    if (!canEditWorkLog(context.role, worker.ownerMemberId, context.currentMemberId)) {
      throw new Error("当前角色不能编辑该记工记录");
    }

    await assertNoDuplicate(worker.id, values.workDate, workLog.id);

    return localWorkLogRepository.updateWorkLog({
      workLog,
      workDate: values.workDate,
      workUnit: values.workUnit,
      remark: normalizeText(values.remark),
      currentUserId: context.currentUserId
    });
  },

  async deleteWorkLog(
    context: WorkerMutationContext,
    workLogId: string
  ): Promise<LocalWorkLog> {
    const { workLog, worker } = await requireVisibleWorkLog(context, workLogId);

    if (!canDeleteWorkLog(context.role, worker.ownerMemberId, context.currentMemberId)) {
      throw new Error("当前角色不能删除该记工记录");
    }

    return localWorkLogRepository.softDeleteWorkLog(workLog, context.currentUserId);
  }
};
