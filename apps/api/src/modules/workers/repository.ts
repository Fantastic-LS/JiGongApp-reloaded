import { randomUUID } from "node:crypto";

import {
  WorkUnit,
  summarizeWorkUnits,
  type WorkUnit as WorkUnitValue
} from "@worklog/shared";

export type WorkerRecord = {
  id: string;
  companyId: string;
  name: string;
  phone: string | null;
  ownerMemberId: string | null;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  serverVersion: number;
};

export type WorkerWorkLogRecord = {
  id: string;
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnitValue;
  remark: string | null;
  deletedAt: Date | null;
};

export type PublicWorker = {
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
  serverVersion: number;
};

export type SyncedWorkerInput = {
  id: string;
  companyId: string;
  name: string;
  phone: string | null;
  ownerMemberId: string | null;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type WorkerWorkStats = {
  totalWorkDays: number;
  totalRecordCount: number;
  halfDayRecordCount: number;
  overtimeRecordCount: number;
  recordsWithRemarksCount: number;
  averageWorkDaysPerRecord: number;
};

export type WorkerStats = WorkerWorkStats & {
  latestWorkDate: string | null;
  selectedRange: WorkerWorkStats;
};

export type PublicWorkerDetail = {
  worker: PublicWorker;
  stats: WorkerStats;
  historicalWorkLogs: Array<{
    id: string;
    workDate: string;
    workUnit: WorkUnitValue;
    remark: string | null;
  }>;
};

function toPublicWorker(worker: WorkerRecord): PublicWorker {
  return {
    id: worker.id,
    companyId: worker.companyId,
    name: worker.name,
    phone: worker.phone,
    ownerMemberId: worker.ownerMemberId,
    remark: worker.remark,
    createdBy: worker.createdBy,
    updatedBy: worker.updatedBy,
    createdAt: worker.createdAt.toISOString(),
    updatedAt: worker.updatedAt.toISOString(),
    deletedAt: worker.deletedAt?.toISOString() ?? null,
    serverVersion: worker.serverVersion
  };
}

function createEmptyStats(): WorkerStats {
  const emptyWorkStats = createWorkStats([]);

  return {
    ...emptyWorkStats,
    latestWorkDate: null,
    selectedRange: emptyWorkStats
  };
}

function createWorkStats(workLogs: readonly WorkerWorkLogRecord[]): WorkerWorkStats {
  const summary = summarizeWorkUnits(workLogs);
  const totalRecordCount = summary.totalEntries;

  return {
    totalWorkDays: summary.totalValue,
    totalRecordCount,
    halfDayRecordCount: summary.byUnit[WorkUnit.HALF_DAY].count,
    overtimeRecordCount: summary.byUnit[WorkUnit.OVERTIME_HALF_DAY].count,
    recordsWithRemarksCount: workLogs.filter((workLog) =>
      Boolean(workLog.remark?.trim())
    ).length,
    averageWorkDaysPerRecord:
      totalRecordCount > 0 ? summary.totalValue / totalRecordCount : 0
  };
}

export type WorkersRepository = ReturnType<typeof createWorkersRepository>;

export function createWorkersRepository() {
  const workersById = new Map<string, WorkerRecord>();
  const workLogsById = new Map<string, WorkerWorkLogRecord>();

  return {
    createWorker(
      input: {
        companyId: string;
        name: string;
        phone: string | null;
        ownerMemberId: string | null;
        remark: string | null;
        currentUserId: string;
      },
      now = new Date()
    ): WorkerRecord {
      const worker: WorkerRecord = {
        id: randomUUID(),
        companyId: input.companyId,
        name: input.name,
        phone: input.phone,
        ownerMemberId: input.ownerMemberId,
        remark: input.remark,
        createdBy: input.currentUserId,
        updatedBy: input.currentUserId,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        serverVersion: 1
      };

      workersById.set(worker.id, worker);
      return worker;
    },

    updateWorker(
      worker: WorkerRecord,
      input: {
        name?: string;
        phone?: string | null;
        ownerMemberId?: string | null;
        remark?: string | null;
        currentUserId: string;
      },
      now = new Date()
    ): WorkerRecord {
      if (input.name !== undefined) {
        worker.name = input.name;
      }

      if (input.phone !== undefined) {
        worker.phone = input.phone;
      }

      if (input.ownerMemberId !== undefined) {
        worker.ownerMemberId = input.ownerMemberId;
      }

      if (input.remark !== undefined) {
        worker.remark = input.remark;
      }

      worker.updatedBy = input.currentUserId;
      worker.updatedAt = now;
      worker.serverVersion += 1;
      return worker;
    },

    softDeleteWorker(
      worker: WorkerRecord,
      currentUserId: string,
      now = new Date()
    ): WorkerRecord {
      worker.deletedAt = now;
      worker.updatedAt = now;
      worker.updatedBy = currentUserId;
      worker.serverVersion += 1;
      return worker;
    },

    findWorkerById(workerId: string): WorkerRecord | null {
      return workersById.get(workerId) ?? null;
    },

    createWorkerFromSync(input: SyncedWorkerInput, now = new Date()): WorkerRecord {
      const worker: WorkerRecord = {
        id: input.id,
        companyId: input.companyId,
        name: input.name,
        phone: input.phone,
        ownerMemberId: input.ownerMemberId,
        remark: input.remark,
        createdBy: input.createdBy,
        updatedBy: input.updatedBy,
        createdAt: input.createdAt,
        updatedAt: now,
        deletedAt: input.deletedAt,
        serverVersion: 1
      };

      workersById.set(worker.id, worker);
      return worker;
    },

    updateWorkerFromSync(
      worker: WorkerRecord,
      input: Partial<SyncedWorkerInput>,
      now = new Date()
    ): WorkerRecord {
      if (input.name !== undefined) {
        worker.name = input.name;
      }

      if (input.phone !== undefined) {
        worker.phone = input.phone;
      }

      if (input.ownerMemberId !== undefined) {
        worker.ownerMemberId = input.ownerMemberId;
      }

      if (input.remark !== undefined) {
        worker.remark = input.remark;
      }

      if (input.deletedAt !== undefined) {
        worker.deletedAt = input.deletedAt;
      }

      worker.updatedBy = input.updatedBy ?? worker.updatedBy;
      worker.updatedAt = now;
      worker.serverVersion += 1;
      return worker;
    },

    listCompanyWorkers(companyId: string): WorkerRecord[] {
      return [...workersById.values()].filter(
        (worker) => worker.companyId === companyId && !worker.deletedAt
      );
    },

    listCompanyWorkersForSync(companyId: string, since?: Date): WorkerRecord[] {
      return [...workersById.values()]
        .filter((worker) => worker.companyId === companyId)
        .filter((worker) => !since || worker.updatedAt > since)
        .sort((left, right) => left.updatedAt.getTime() - right.updatedAt.getTime());
    },

    addWorkLogForTests(input: {
      companyId: string;
      workerId: string;
      workDate: string;
      workUnit?: WorkUnitValue;
      remark?: string | null;
    }): WorkerWorkLogRecord {
      const workLog: WorkerWorkLogRecord = {
        id: randomUUID(),
        companyId: input.companyId,
        workerId: input.workerId,
        workDate: input.workDate,
        workUnit: input.workUnit ?? WorkUnit.FULL_DAY,
        remark: input.remark ?? null,
        deletedAt: null
      };

      workLogsById.set(workLog.id, workLog);
      return workLog;
    },

    getWorkerDetail(
      worker: WorkerRecord,
      range?: { startDate?: string; endDate?: string }
    ): PublicWorkerDetail {
      const allLogs = [...workLogsById.values()]
        .filter((workLog) => workLog.workerId === worker.id && !workLog.deletedAt)
        .sort((left, right) => right.workDate.localeCompare(left.workDate));

      if (allLogs.length === 0) {
        return {
          worker: toPublicWorker(worker),
          stats: createEmptyStats(),
          historicalWorkLogs: []
        };
      }

      const selectedLogs = allLogs.filter((workLog) => {
        if (range?.startDate && workLog.workDate < range.startDate) {
          return false;
        }

        if (range?.endDate && workLog.workDate > range.endDate) {
          return false;
        }

        return true;
      });
      const allStats = createWorkStats(allLogs);
      const selectedRangeStats = createWorkStats(selectedLogs);

      return {
        worker: toPublicWorker(worker),
        stats: {
          ...allStats,
          latestWorkDate: allLogs[0]?.workDate ?? null,
          selectedRange: selectedRangeStats
        },
        historicalWorkLogs: allLogs.map((workLog) => ({
          id: workLog.id,
          workDate: workLog.workDate,
          workUnit: workLog.workUnit,
          remark: workLog.remark
        }))
      };
    },

    toPublicWorker,

    resetForTests(): void {
      workersById.clear();
      workLogsById.clear();
    }
  };
}

export const workersRepository = createWorkersRepository();
