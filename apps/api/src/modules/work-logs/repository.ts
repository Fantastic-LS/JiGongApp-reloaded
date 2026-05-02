import { randomUUID } from "node:crypto";

import type { WorkUnit } from "@worklog/shared";

export type WorkLogRecord = {
  id: string;
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  serverVersion: number;
};

export type PublicWorkLog = {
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
  serverVersion: number;
};

export type SyncedWorkLogInput = {
  id: string;
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

function toPublicWorkLog(workLog: WorkLogRecord): PublicWorkLog {
  return {
    id: workLog.id,
    companyId: workLog.companyId,
    workerId: workLog.workerId,
    workDate: workLog.workDate,
    workUnit: workLog.workUnit,
    remark: workLog.remark,
    createdBy: workLog.createdBy,
    updatedBy: workLog.updatedBy,
    createdAt: workLog.createdAt.toISOString(),
    updatedAt: workLog.updatedAt.toISOString(),
    deletedAt: workLog.deletedAt?.toISOString() ?? null,
    serverVersion: workLog.serverVersion
  };
}

export type WorkLogsRepository = ReturnType<typeof createWorkLogsRepository>;

export function createWorkLogsRepository() {
  const workLogsById = new Map<string, WorkLogRecord>();

  return {
    createWorkLog(
      input: {
        companyId: string;
        workerId: string;
        workDate: string;
        workUnit: WorkUnit;
        remark: string | null;
        currentUserId: string;
      },
      now = new Date()
    ): WorkLogRecord {
      const workLog: WorkLogRecord = {
        id: randomUUID(),
        companyId: input.companyId,
        workerId: input.workerId,
        workDate: input.workDate,
        workUnit: input.workUnit,
        remark: input.remark,
        createdBy: input.currentUserId,
        updatedBy: input.currentUserId,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        serverVersion: 1
      };

      workLogsById.set(workLog.id, workLog);
      return workLog;
    },

    updateWorkLog(
      workLog: WorkLogRecord,
      input: {
        workDate?: string;
        workUnit?: WorkUnit;
        remark?: string | null;
        currentUserId: string;
      },
      now = new Date()
    ): WorkLogRecord {
      if (input.workDate !== undefined) {
        workLog.workDate = input.workDate;
      }

      if (input.workUnit !== undefined) {
        workLog.workUnit = input.workUnit;
      }

      if (input.remark !== undefined) {
        workLog.remark = input.remark;
      }

      workLog.updatedBy = input.currentUserId;
      workLog.updatedAt = now;
      workLog.serverVersion += 1;
      return workLog;
    },

    softDeleteWorkLog(
      workLog: WorkLogRecord,
      currentUserId: string,
      now = new Date()
    ): WorkLogRecord {
      workLog.deletedAt = now;
      workLog.updatedAt = now;
      workLog.updatedBy = currentUserId;
      workLog.serverVersion += 1;
      return workLog;
    },

    findWorkLogById(workLogId: string): WorkLogRecord | null {
      return workLogsById.get(workLogId) ?? null;
    },

    createWorkLogFromSync(input: SyncedWorkLogInput, now = new Date()): WorkLogRecord {
      const workLog: WorkLogRecord = {
        id: input.id,
        companyId: input.companyId,
        workerId: input.workerId,
        workDate: input.workDate,
        workUnit: input.workUnit,
        remark: input.remark,
        createdBy: input.createdBy,
        updatedBy: input.updatedBy,
        createdAt: input.createdAt,
        updatedAt: now,
        deletedAt: input.deletedAt,
        serverVersion: 1
      };

      workLogsById.set(workLog.id, workLog);
      return workLog;
    },

    updateWorkLogFromSync(
      workLog: WorkLogRecord,
      input: Partial<SyncedWorkLogInput>,
      now = new Date()
    ): WorkLogRecord {
      if (input.workDate !== undefined) {
        workLog.workDate = input.workDate;
      }

      if (input.workUnit !== undefined) {
        workLog.workUnit = input.workUnit;
      }

      if (input.remark !== undefined) {
        workLog.remark = input.remark;
      }

      if (input.deletedAt !== undefined) {
        workLog.deletedAt = input.deletedAt;
      }

      workLog.updatedBy = input.updatedBy ?? workLog.updatedBy;
      workLog.updatedAt = now;
      workLog.serverVersion += 1;
      return workLog;
    },

    findActiveByWorkerDate(
      workerId: string,
      workDate: string,
      excludeWorkLogId?: string
    ): WorkLogRecord | null {
      return (
        [...workLogsById.values()].find(
          (workLog) =>
            workLog.workerId === workerId &&
            workLog.workDate === workDate &&
            !workLog.deletedAt &&
            workLog.id !== excludeWorkLogId
        ) ?? null
      );
    },

    listCompanyWorkLogs(input: {
      companyId: string;
      workerId?: string;
      startDate?: string;
      endDate?: string;
    }): WorkLogRecord[] {
      return [...workLogsById.values()]
        .filter((workLog) => workLog.companyId === input.companyId && !workLog.deletedAt)
        .filter((workLog) => !input.workerId || workLog.workerId === input.workerId)
        .filter((workLog) => !input.startDate || workLog.workDate >= input.startDate)
        .filter((workLog) => !input.endDate || workLog.workDate <= input.endDate)
        .sort((left, right) => right.workDate.localeCompare(left.workDate));
    },

    listCompanyWorkLogsForSync(companyId: string, since?: Date): WorkLogRecord[] {
      return [...workLogsById.values()]
        .filter((workLog) => workLog.companyId === companyId)
        .filter((workLog) => !since || workLog.updatedAt > since)
        .sort((left, right) => left.updatedAt.getTime() - right.updatedAt.getTime());
    },

    toPublicWorkLog,

    resetForTests(): void {
      workLogsById.clear();
    }
  };
}

export const workLogsRepository = createWorkLogsRepository();
