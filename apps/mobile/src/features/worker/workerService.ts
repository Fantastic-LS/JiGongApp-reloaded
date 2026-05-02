import {
  Role,
  canAssignWorker,
  canCreateWorker,
  canDeleteWorker,
  canEditWorker,
  canViewWorker
} from "@worklog/shared";

import { localWorkerRepository } from "./localWorkerRepository";
import type {
  LocalWorker,
  WorkerDetail,
  WorkerFormValues,
  WorkerListFilters,
  WorkerMutationContext
} from "./types";

function normalizeText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function isBusinessDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function normalizeDetailRange(range?: {
  startDate?: string;
  endDate?: string;
}): { startDate?: string; endDate?: string } | undefined {
  const normalized: { startDate?: string; endDate?: string } = {};
  const startDate = range?.startDate?.trim();
  const endDate = range?.endDate?.trim();

  if (startDate) {
    if (!isBusinessDate(startDate)) {
      throw new Error("开始日期必须使用 YYYY-MM-DD");
    }

    normalized.startDate = startDate;
  }

  if (endDate) {
    if (!isBusinessDate(endDate)) {
      throw new Error("结束日期必须使用 YYYY-MM-DD");
    }

    normalized.endDate = endDate;
  }

  if (normalized.startDate && normalized.endDate && normalized.startDate > normalized.endDate) {
    throw new Error("开始日期不能晚于结束日期");
  }

  return normalized.startDate || normalized.endDate ? normalized : undefined;
}

function resolveCreateOwner(
  context: WorkerMutationContext,
  requestedOwnerMemberId: string | null
): string | null {
  if (context.role === Role.TEAM_LEADER) {
    return context.currentMemberId;
  }

  if (!canAssignWorker(context.role) && requestedOwnerMemberId) {
    throw new Error("当前角色不能分配工人归属");
  }

  return requestedOwnerMemberId;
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

export const workerService = {
  async listWorkers(
    context: WorkerMutationContext,
    filters: Omit<WorkerListFilters, "companyId">
  ): Promise<LocalWorker[]> {
    const ownerMemberId =
      context.role === Role.TEAM_LEADER ? context.currentMemberId : filters.ownerMemberId;
    const repositoryFilters: WorkerListFilters = {
      companyId: context.companyId
    };

    if (filters.search !== undefined) {
      repositoryFilters.search = filters.search;
    }

    if (ownerMemberId !== undefined) {
      repositoryFilters.ownerMemberId = ownerMemberId;
    }

    const workers = await localWorkerRepository.listWorkers(repositoryFilters);

    return workers.filter((worker) =>
      canViewWorker(context.role, worker.ownerMemberId, context.currentMemberId)
    );
  },

  async createWorker(
    context: WorkerMutationContext,
    values: WorkerFormValues
  ): Promise<LocalWorker> {
    const ownerMemberId = resolveCreateOwner(context, values.ownerMemberId);

    if (!canCreateWorker(context.role, ownerMemberId, context.currentMemberId)) {
      throw new Error("当前角色不能创建该归属工人");
    }

    return localWorkerRepository.createWorker({
      companyId: context.companyId,
      name: values.name,
      phone: normalizeText(values.phone),
      ownerMemberId,
      remark: normalizeText(values.remark),
      currentUserId: context.currentUserId
    });
  },

  async getWorkerDetail(
    context: WorkerMutationContext,
    workerId: string,
    range?: { startDate?: string; endDate?: string }
  ): Promise<WorkerDetail> {
    const worker = await requireVisibleWorker(context, workerId);
    const detail = await localWorkerRepository.getWorkerDetail(
      worker.id,
      normalizeDetailRange(range)
    );

    if (!detail) {
      throw new Error("工人不存在或已删除");
    }

    return detail;
  },

  async updateWorker(
    context: WorkerMutationContext,
    workerId: string,
    values: WorkerFormValues
  ): Promise<LocalWorker> {
    const worker = await requireVisibleWorker(context, workerId);

    if (!canEditWorker(context.role, worker.ownerMemberId, context.currentMemberId)) {
      throw new Error("当前角色无权编辑该工人");
    }

    const nextOwnerMemberId =
      context.role === Role.TEAM_LEADER
        ? worker.ownerMemberId
        : values.ownerMemberId;

    if (nextOwnerMemberId !== worker.ownerMemberId && !canAssignWorker(context.role)) {
      throw new Error("当前角色不能修改工人归属");
    }

    return localWorkerRepository.updateWorker({
      worker,
      name: values.name,
      phone: normalizeText(values.phone),
      ownerMemberId: nextOwnerMemberId,
      remark: normalizeText(values.remark),
      currentUserId: context.currentUserId
    });
  },

  async deleteWorker(
    context: WorkerMutationContext,
    workerId: string
  ): Promise<LocalWorker> {
    const worker = await requireVisibleWorker(context, workerId);

    if (!canDeleteWorker(context.role)) {
      throw new Error("当前角色不能删除工人");
    }

    return localWorkerRepository.softDeleteWorker(worker, context.currentUserId);
  }
};
