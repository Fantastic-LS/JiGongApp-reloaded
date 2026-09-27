import { randomUUID } from "node:crypto";

import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";

import {
  WorkUnit,
  summarizeWorkUnits,
  type WorkUnit as WorkUnitValue
} from "@worklog/shared";

import {
  createApiDatabaseClientFromEnv,
  type ApiDatabaseClient
} from "../../db/client.js";
import { workLogs as workLogsTable, workers as workersTable } from "../../db/schema.js";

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

export type WorkersRepository = {
  createWorker(
    input: {
      companyId: string;
      name: string;
      phone: string | null;
      ownerMemberId: string | null;
      remark: string | null;
      currentUserId: string;
    },
    now?: Date
  ): Promise<WorkerRecord>;
  updateWorker(
    worker: WorkerRecord,
    input: {
      name?: string;
      phone?: string | null;
      ownerMemberId?: string | null;
      remark?: string | null;
      currentUserId: string;
    },
    now?: Date
  ): Promise<WorkerRecord>;
  softDeleteWorker(
    worker: WorkerRecord,
    currentUserId: string,
    now?: Date
  ): Promise<WorkerRecord>;
  findWorkerById(workerId: string): Promise<WorkerRecord | null>;
  createWorkerFromSync(input: SyncedWorkerInput, now?: Date): Promise<WorkerRecord>;
  updateWorkerFromSync(
    worker: WorkerRecord,
    input: Partial<SyncedWorkerInput>,
    now?: Date
  ): Promise<WorkerRecord>;
  listCompanyWorkers(companyId: string): Promise<WorkerRecord[]>;
  listCompanyWorkersForSync(companyId: string, since?: Date): Promise<WorkerRecord[]>;
  addWorkLogForTests(input: {
    companyId: string;
    workerId: string;
    workDate: string;
    workUnit?: WorkUnitValue;
    remark?: string | null;
  }): Promise<WorkerWorkLogRecord>;
  getWorkerDetail(
    worker: WorkerRecord,
    range?: { startDate?: string; endDate?: string }
  ): Promise<PublicWorkerDetail>;
  toPublicWorker(worker: WorkerRecord): PublicWorker;
  resetForTests(): Promise<void>;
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

function mapWorker(row: typeof workersTable.$inferSelect): WorkerRecord {
  return {
    id: row.id,
    companyId: row.companyId,
    name: row.name,
    phone: row.phone,
    ownerMemberId: row.ownerMemberId,
    remark: row.remark,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
    serverVersion: row.serverVersion
  };
}

function mapWorkerWorkLog(row: typeof workLogsTable.$inferSelect): WorkerWorkLogRecord {
  return {
    id: row.id,
    companyId: row.companyId,
    workerId: row.workerId,
    workDate: row.workDate,
    workUnit: row.workUnit,
    remark: row.remark,
    deletedAt: row.deletedAt
  };
}

function requireReturnedRow<T>(row: T | undefined, operation: string): T {
  if (!row) {
    throw new Error(`${operation} did not return a row`);
  }

  return row;
}

export function createWorkersRepository(): WorkersRepository {
  const workersById = new Map<string, WorkerRecord>();
  const workLogsById = new Map<string, WorkerWorkLogRecord>();

  return {
    async createWorker(
      input: {
        companyId: string;
        name: string;
        phone: string | null;
        ownerMemberId: string | null;
        remark: string | null;
        currentUserId: string;
      },
      now = new Date()
    ): Promise<WorkerRecord> {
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

    async updateWorker(
      worker: WorkerRecord,
      input: {
        name?: string;
        phone?: string | null;
        ownerMemberId?: string | null;
        remark?: string | null;
        currentUserId: string;
      },
      now = new Date()
    ): Promise<WorkerRecord> {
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

    async softDeleteWorker(
      worker: WorkerRecord,
      currentUserId: string,
      now = new Date()
    ): Promise<WorkerRecord> {
      worker.deletedAt = now;
      worker.updatedAt = now;
      worker.updatedBy = currentUserId;
      worker.serverVersion += 1;
      return worker;
    },

    async findWorkerById(workerId: string): Promise<WorkerRecord | null> {
      return workersById.get(workerId) ?? null;
    },

    async createWorkerFromSync(
      input: SyncedWorkerInput,
      now = new Date()
    ): Promise<WorkerRecord> {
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

    async updateWorkerFromSync(
      worker: WorkerRecord,
      input: Partial<SyncedWorkerInput>,
      now = new Date()
    ): Promise<WorkerRecord> {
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

    async listCompanyWorkers(companyId: string): Promise<WorkerRecord[]> {
      return [...workersById.values()].filter(
        (worker) => worker.companyId === companyId && !worker.deletedAt
      );
    },

    async listCompanyWorkersForSync(
      companyId: string,
      since?: Date
    ): Promise<WorkerRecord[]> {
      return [...workersById.values()]
        .filter((worker) => worker.companyId === companyId)
        .filter((worker) => !since || worker.updatedAt > since)
        .sort((left, right) => left.updatedAt.getTime() - right.updatedAt.getTime());
    },

    async addWorkLogForTests(input: {
      companyId: string;
      workerId: string;
      workDate: string;
      workUnit?: WorkUnitValue;
      remark?: string | null;
    }): Promise<WorkerWorkLogRecord> {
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

    async getWorkerDetail(
      worker: WorkerRecord,
      range?: { startDate?: string; endDate?: string }
    ): Promise<PublicWorkerDetail> {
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

    async resetForTests(): Promise<void> {
      workersById.clear();
      workLogsById.clear();
    }
  };
}

export function createPostgresWorkersRepository(
  client: ApiDatabaseClient = createApiDatabaseClientFromEnv()
): WorkersRepository {
  const db = client.db;

  return {
    async createWorker(
      input: {
        companyId: string;
        name: string;
        phone: string | null;
        ownerMemberId: string | null;
        remark: string | null;
        currentUserId: string;
      },
      now = new Date()
    ): Promise<WorkerRecord> {
      const [row] = await db
        .insert(workersTable)
        .values({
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
        })
        .returning();

      return mapWorker(requireReturnedRow(row, "createWorker"));
    },

    async updateWorker(
      worker: WorkerRecord,
      input: {
        name?: string;
        phone?: string | null;
        ownerMemberId?: string | null;
        remark?: string | null;
        currentUserId: string;
      },
      now = new Date()
    ): Promise<WorkerRecord> {
      const [row] = await db
        .update(workersTable)
        .set({
          name: input.name ?? worker.name,
          phone: input.phone !== undefined ? input.phone : worker.phone,
          ownerMemberId:
            input.ownerMemberId !== undefined ? input.ownerMemberId : worker.ownerMemberId,
          remark: input.remark !== undefined ? input.remark : worker.remark,
          updatedBy: input.currentUserId,
          updatedAt: now,
          serverVersion: sql`${workersTable.serverVersion} + 1`
        })
        .where(eq(workersTable.id, worker.id))
        .returning();

      return mapWorker(requireReturnedRow(row, "updateWorker"));
    },

    async softDeleteWorker(
      worker: WorkerRecord,
      currentUserId: string,
      now = new Date()
    ): Promise<WorkerRecord> {
      const [row] = await db
        .update(workersTable)
        .set({
          deletedAt: now,
          updatedBy: currentUserId,
          updatedAt: now,
          serverVersion: sql`${workersTable.serverVersion} + 1`
        })
        .where(eq(workersTable.id, worker.id))
        .returning();

      return mapWorker(requireReturnedRow(row, "softDeleteWorker"));
    },

    async findWorkerById(workerId: string): Promise<WorkerRecord | null> {
      const [row] = await db
        .select()
        .from(workersTable)
        .where(eq(workersTable.id, workerId))
        .limit(1);

      return row ? mapWorker(row) : null;
    },

    async createWorkerFromSync(
      input: SyncedWorkerInput,
      now = new Date()
    ): Promise<WorkerRecord> {
      const [row] = await db
        .insert(workersTable)
        .values({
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
        })
        .returning();

      return mapWorker(requireReturnedRow(row, "createWorkerFromSync"));
    },

    async updateWorkerFromSync(
      worker: WorkerRecord,
      input: Partial<SyncedWorkerInput>,
      now = new Date()
    ): Promise<WorkerRecord> {
      const [row] = await db
        .update(workersTable)
        .set({
          name: input.name ?? worker.name,
          phone: input.phone !== undefined ? input.phone : worker.phone,
          ownerMemberId:
            input.ownerMemberId !== undefined ? input.ownerMemberId : worker.ownerMemberId,
          remark: input.remark !== undefined ? input.remark : worker.remark,
          deletedAt: input.deletedAt !== undefined ? input.deletedAt : worker.deletedAt,
          updatedBy: input.updatedBy ?? worker.updatedBy,
          updatedAt: now,
          serverVersion: sql`${workersTable.serverVersion} + 1`
        })
        .where(eq(workersTable.id, worker.id))
        .returning();

      return mapWorker(requireReturnedRow(row, "updateWorkerFromSync"));
    },

    async listCompanyWorkers(companyId: string): Promise<WorkerRecord[]> {
      const rows = await db
        .select()
        .from(workersTable)
        .where(and(eq(workersTable.companyId, companyId), isNull(workersTable.deletedAt)))
        .orderBy(desc(workersTable.updatedAt));

      return rows.map(mapWorker);
    },

    async listCompanyWorkersForSync(
      companyId: string,
      since?: Date
    ): Promise<WorkerRecord[]> {
      const clauses = [eq(workersTable.companyId, companyId)];

      if (since) {
        clauses.push(gt(workersTable.updatedAt, since));
      }

      const rows = await db
        .select()
        .from(workersTable)
        .where(and(...clauses))
        .orderBy(workersTable.updatedAt);

      return rows.map(mapWorker);
    },

    async addWorkLogForTests(input: {
      companyId: string;
      workerId: string;
      workDate: string;
      workUnit?: WorkUnitValue;
      remark?: string | null;
    }): Promise<WorkerWorkLogRecord> {
      const worker = await this.findWorkerById(input.workerId);

      if (!worker) {
        throw new Error("Worker must exist before adding a test work log");
      }

      const [row] = await db
        .insert(workLogsTable)
        .values({
          id: randomUUID(),
          companyId: input.companyId,
          workerId: input.workerId,
          workDate: input.workDate,
          workUnit: input.workUnit ?? WorkUnit.FULL_DAY,
          remark: input.remark ?? null,
          createdBy: worker.createdBy,
          updatedBy: worker.updatedBy,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          serverVersion: 1
        })
        .returning();

      return mapWorkerWorkLog(requireReturnedRow(row, "addWorkLogForTests"));
    },

    async getWorkerDetail(
      worker: WorkerRecord,
      range?: { startDate?: string; endDate?: string }
    ): Promise<PublicWorkerDetail> {
      const rows = await db
        .select()
        .from(workLogsTable)
        .where(and(eq(workLogsTable.workerId, worker.id), isNull(workLogsTable.deletedAt)))
        .orderBy(desc(workLogsTable.workDate), desc(workLogsTable.updatedAt));
      const allLogs = rows.map(mapWorkerWorkLog);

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

    async resetForTests(): Promise<void> {
      await db.delete(workLogsTable);
      await db.delete(workersTable);
    }
  };
}

export function createDefaultWorkersRepository(): WorkersRepository {
  if (process.env.BUSINESS_REPOSITORY_MODE === "postgres") {
    return createPostgresWorkersRepository();
  }

  return createWorkersRepository();
}

export const workersRepository = createDefaultWorkersRepository();
