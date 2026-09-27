import * as SQLite from "expo-sqlite";
import {
  SyncStatus,
  WorkUnit,
  summarizeWorkUnits,
  type WorkUnit as WorkUnitValue
} from "@worklog/shared";

import { notifyLocalMutation } from "@/features/sync/syncEvents";
import { withTransaction } from "@/db/transaction";

import type {
  LocalWorker,
  WorkerDetail,
  WorkerListFilters,
  WorkerWorkStats,
  WorkerWorkLogHistoryItem
} from "./types";

type WorkerRow = {
  id: string;
  company_id: string;
  name: string;
  phone: string | null;
  owner_member_id: string | null;
  remark: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_version: number;
  sync_status: SyncStatus;
};

type WorkLogRow = {
  id: string;
  work_date: string;
  work_unit: WorkUnitValue;
  remark: string | null;
  sync_status: SyncStatus;
  updated_at: string;
};

type CreateWorkerInput = {
  companyId: string;
  name: string;
  phone: string | null;
  ownerMemberId: string | null;
  remark: string | null;
  currentUserId: string;
};

type UpdateWorkerInput = {
  worker: LocalWorker;
  name?: string;
  phone?: string | null;
  ownerMemberId?: string | null;
  remark?: string | null;
  currentUserId: string;
};

type SyncOperationInput = {
  companyId: string;
  entityId: string;
  operation: "CREATE" | "UPDATE" | "DELETE";
  payload: Record<string, unknown>;
  baseServerVersion: number;
  now: string;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

function createClientId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function toNullableText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function mapWorker(row: WorkerRow): LocalWorker {
  return {
    id: row.id,
    companyId: row.company_id,
    name: row.name,
    phone: row.phone,
    ownerMemberId: row.owner_member_id,
    remark: row.remark,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    serverVersion: row.server_version,
    syncStatus: row.sync_status
  };
}

function mapWorkLog(row: WorkLogRow): WorkerWorkLogHistoryItem {
  return {
    id: row.id,
    workDate: row.work_date,
    workUnit: row.work_unit,
    remark: row.remark,
    syncStatus: row.sync_status,
    updatedAt: row.updated_at
  };
}

function createWorkStats(
  workLogs: readonly WorkerWorkLogHistoryItem[]
): WorkerWorkStats {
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

async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync("worklog-local.db").then(async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS workers (
          id TEXT PRIMARY KEY NOT NULL,
          company_id TEXT NOT NULL,
          name TEXT NOT NULL,
          phone TEXT,
          owner_member_id TEXT,
          remark TEXT,
          created_by TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          server_version INTEGER NOT NULL DEFAULT 0,
          sync_status TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS workers_company_idx
          ON workers(company_id);
        CREATE INDEX IF NOT EXISTS workers_owner_member_idx
          ON workers(owner_member_id);
        CREATE INDEX IF NOT EXISTS workers_updated_at_idx
          ON workers(updated_at);
        CREATE TABLE IF NOT EXISTS work_logs (
          id TEXT PRIMARY KEY NOT NULL,
          company_id TEXT NOT NULL,
          worker_id TEXT NOT NULL,
          work_date TEXT NOT NULL,
          work_unit TEXT NOT NULL,
          remark TEXT,
          created_by TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          server_version INTEGER NOT NULL DEFAULT 0,
          sync_status TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS work_logs_worker_date_idx
          ON work_logs(worker_id, work_date);
        CREATE TABLE IF NOT EXISTS sync_operations (
          id TEXT PRIMARY KEY NOT NULL,
          client_mutation_id TEXT NOT NULL UNIQUE,
          company_id TEXT,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          operation TEXT NOT NULL,
          payload TEXT NOT NULL,
          base_server_version INTEGER,
          status TEXT NOT NULL,
          error_message TEXT,
          attempt_count INTEGER NOT NULL DEFAULT 0,
          last_attempt_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS sync_operations_status_created_at_idx
          ON sync_operations(status, created_at);
        CREATE INDEX IF NOT EXISTS sync_operations_entity_idx
          ON sync_operations(entity_type, entity_id);
      `);
      return db;
    });
  }

  return databasePromise;
}

async function enqueueWorkerSyncOperation(
  db: SQLite.SQLiteDatabase,
  input: SyncOperationInput
): Promise<void> {
  const operationId = createClientId("syncop");

  await db.runAsync(
    `INSERT INTO sync_operations (
      id,
      client_mutation_id,
      company_id,
      entity_type,
      entity_id,
      operation,
      payload,
      base_server_version,
      status,
      error_message,
      attempt_count,
      last_attempt_at,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, NULL, ?, ?)`,
    [
      operationId,
      operationId,
      input.companyId,
      "workers",
      input.entityId,
      input.operation,
      JSON.stringify(input.payload),
      input.baseServerVersion,
      SyncStatus.PENDING,
      input.now,
      input.now
    ]
  );
}

async function loadWorkerById(
  db: SQLite.SQLiteDatabase,
  workerId: string
): Promise<LocalWorker | null> {
  const row = await db.getFirstAsync<WorkerRow>(
    "SELECT * FROM workers WHERE id = ? LIMIT 1",
    [workerId]
  );

  return row ? mapWorker(row) : null;
}

export const localWorkerRepository = {
  async listWorkers(filters: WorkerListFilters): Promise<LocalWorker[]> {
    const db = await getDatabase();
    const clauses = ["company_id = ?", "deleted_at IS NULL"];
    const params: Array<string | null> = [filters.companyId];

    if (filters.ownerMemberId === "UNASSIGNED") {
      clauses.push("owner_member_id IS NULL");
    } else if (filters.ownerMemberId) {
      clauses.push("owner_member_id = ?");
      params.push(filters.ownerMemberId);
    }

    const search = filters.search?.trim().toLowerCase();

    if (search) {
      clauses.push("(LOWER(name) LIKE ? OR LOWER(COALESCE(phone, '')) LIKE ?)");
      params.push(`%${search}%`, `%${search}%`);
    }

    const rows = await db.getAllAsync<WorkerRow>(
      `SELECT * FROM workers WHERE ${clauses.join(" AND ")} ORDER BY updated_at DESC`,
      params
    );

    return rows.map(mapWorker);
  },

  async getWorkerById(workerId: string): Promise<LocalWorker | null> {
    const db = await getDatabase();
    return loadWorkerById(db, workerId);
  },

  async createWorker(input: CreateWorkerInput): Promise<LocalWorker> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const worker: LocalWorker = {
      id: createClientId("worker"),
      companyId: input.companyId,
      name: input.name.trim(),
      phone: toNullableText(input.phone),
      ownerMemberId: input.ownerMemberId,
      remark: toNullableText(input.remark),
      createdBy: input.currentUserId,
      updatedBy: input.currentUserId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      serverVersion: 0,
      syncStatus: SyncStatus.PENDING
    };

    await withTransaction(db, async () => {
      await db.runAsync(
        `INSERT INTO workers (
          id,
          company_id,
          name,
          phone,
          owner_member_id,
          remark,
          created_by,
          updated_by,
          created_at,
          updated_at,
          deleted_at,
          server_version,
          sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
        [
          worker.id,
          worker.companyId,
          worker.name,
          worker.phone,
          worker.ownerMemberId,
          worker.remark,
          worker.createdBy,
          worker.updatedBy,
          worker.createdAt,
          worker.updatedAt,
          worker.serverVersion,
          worker.syncStatus
        ]
      );
      await enqueueWorkerSyncOperation(db, {
        companyId: worker.companyId,
        entityId: worker.id,
        operation: "CREATE",
        payload: worker,
        baseServerVersion: 0,
        now
      });
    });
    notifyLocalMutation();

    return worker;
  },

  async updateWorker(input: UpdateWorkerInput): Promise<LocalWorker> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const nextWorker: LocalWorker = {
      ...input.worker,
      name: input.name?.trim() ?? input.worker.name,
      phone:
        input.phone !== undefined ? toNullableText(input.phone) : input.worker.phone,
      ownerMemberId:
        input.ownerMemberId !== undefined
          ? input.ownerMemberId
          : input.worker.ownerMemberId,
      remark:
        input.remark !== undefined
          ? toNullableText(input.remark)
          : input.worker.remark,
      updatedBy: input.currentUserId,
      updatedAt: now,
      syncStatus: SyncStatus.PENDING
    };

    await withTransaction(db, async () => {
      await db.runAsync(
        `UPDATE workers
         SET name = ?,
             phone = ?,
             owner_member_id = ?,
             remark = ?,
             updated_by = ?,
             updated_at = ?,
             sync_status = ?
         WHERE id = ?`,
        [
          nextWorker.name,
          nextWorker.phone,
          nextWorker.ownerMemberId,
          nextWorker.remark,
          nextWorker.updatedBy,
          nextWorker.updatedAt,
          nextWorker.syncStatus,
          nextWorker.id
        ]
      );
      await enqueueWorkerSyncOperation(db, {
        companyId: nextWorker.companyId,
        entityId: nextWorker.id,
        operation: "UPDATE",
        payload: nextWorker,
        baseServerVersion: input.worker.serverVersion,
        now
      });
    });
    notifyLocalMutation();

    return nextWorker;
  },

  async softDeleteWorker(
    worker: LocalWorker,
    currentUserId: string
  ): Promise<LocalWorker> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const nextWorker: LocalWorker = {
      ...worker,
      deletedAt: now,
      updatedBy: currentUserId,
      updatedAt: now,
      syncStatus: SyncStatus.PENDING
    };

    await withTransaction(db, async () => {
      await db.runAsync(
        `UPDATE workers
         SET deleted_at = ?,
             updated_by = ?,
             updated_at = ?,
             sync_status = ?
         WHERE id = ?`,
        [
          nextWorker.deletedAt,
          nextWorker.updatedBy,
          nextWorker.updatedAt,
          nextWorker.syncStatus,
          nextWorker.id
        ]
      );
      await enqueueWorkerSyncOperation(db, {
        companyId: worker.companyId,
        entityId: worker.id,
        operation: "DELETE",
        payload: nextWorker,
        baseServerVersion: worker.serverVersion,
        now
      });
    });
    notifyLocalMutation();

    return nextWorker;
  },

  async getWorkerDetail(
    workerId: string,
    range?: { startDate?: string; endDate?: string }
  ): Promise<WorkerDetail | null> {
    const db = await getDatabase();
    const worker = await loadWorkerById(db, workerId);

    if (!worker || worker.deletedAt) {
      return null;
    }

    const rows = await db.getAllAsync<WorkLogRow>(
      `SELECT id, work_date, work_unit, remark, sync_status, updated_at
       FROM work_logs
       WHERE worker_id = ? AND deleted_at IS NULL
       ORDER BY work_date DESC, updated_at DESC`,
      [workerId]
    );
    const historicalWorkLogs = rows.map(mapWorkLog);
    const selectedLogs = historicalWorkLogs.filter((workLog) => {
      if (range?.startDate && workLog.workDate < range.startDate) {
        return false;
      }

      if (range?.endDate && workLog.workDate > range.endDate) {
        return false;
      }

      return true;
    });
    const totalStats = createWorkStats(historicalWorkLogs);
    const selectedRangeStats = createWorkStats(selectedLogs);

    return {
      worker,
      stats: {
        ...totalStats,
        latestWorkDate: historicalWorkLogs[0]?.workDate ?? null,
        selectedRange: selectedRangeStats
      },
      historicalWorkLogs
    };
  }
};
