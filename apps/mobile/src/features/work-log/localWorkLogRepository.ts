import * as SQLite from "expo-sqlite";
import { SyncStatus, type WorkUnit } from "@worklog/shared";

import { notifyLocalMutation } from "@/features/sync/syncEvents";

import type { LocalWorkLog, WorkLogListFilters } from "./types";

type WorkLogRow = {
  id: string;
  company_id: string;
  worker_id: string;
  work_date: string;
  work_unit: WorkUnit;
  remark: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_version: number;
  sync_status: SyncStatus;
};

type CreateWorkLogInput = {
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  currentUserId: string;
};

type UpdateWorkLogInput = {
  workLog: LocalWorkLog;
  workDate?: string;
  workUnit?: WorkUnit;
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

function mapWorkLog(row: WorkLogRow): LocalWorkLog {
  return {
    id: row.id,
    companyId: row.company_id,
    workerId: row.worker_id,
    workDate: row.work_date,
    workUnit: row.work_unit,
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
        CREATE INDEX IF NOT EXISTS work_logs_company_date_idx
          ON work_logs(company_id, work_date);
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

async function enqueueWorkLogSyncOperation(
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
      "work_logs",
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

async function loadWorkLogById(
  db: SQLite.SQLiteDatabase,
  workLogId: string
): Promise<LocalWorkLog | null> {
  const row = await db.getFirstAsync<WorkLogRow>(
    "SELECT * FROM work_logs WHERE id = ? LIMIT 1",
    [workLogId]
  );

  return row ? mapWorkLog(row) : null;
}

export const localWorkLogRepository = {
  async listWorkLogs(filters: WorkLogListFilters): Promise<LocalWorkLog[]> {
    const db = await getDatabase();
    const clauses = ["company_id = ?", "deleted_at IS NULL"];
    const params: string[] = [filters.companyId];

    if (filters.workerId) {
      clauses.push("worker_id = ?");
      params.push(filters.workerId);
    }

    if (filters.startDate) {
      clauses.push("work_date >= ?");
      params.push(filters.startDate);
    }

    if (filters.endDate) {
      clauses.push("work_date <= ?");
      params.push(filters.endDate);
    }

    const rows = await db.getAllAsync<WorkLogRow>(
      `SELECT * FROM work_logs WHERE ${clauses.join(" AND ")} ORDER BY work_date DESC, updated_at DESC`,
      params
    );

    return rows.map(mapWorkLog);
  },

  async getWorkLogById(workLogId: string): Promise<LocalWorkLog | null> {
    const db = await getDatabase();
    return loadWorkLogById(db, workLogId);
  },

  async findActiveByWorkerDate(
    workerId: string,
    workDate: string,
    excludeWorkLogId?: string
  ): Promise<LocalWorkLog | null> {
    const db = await getDatabase();
    const params = excludeWorkLogId
      ? [workerId, workDate, excludeWorkLogId]
      : [workerId, workDate];
    const excludeClause = excludeWorkLogId ? "AND id != ?" : "";
    const row = await db.getFirstAsync<WorkLogRow>(
      `SELECT * FROM work_logs
       WHERE worker_id = ? AND work_date = ? AND deleted_at IS NULL ${excludeClause}
       LIMIT 1`,
      params
    );

    return row ? mapWorkLog(row) : null;
  },

  async createWorkLog(input: CreateWorkLogInput): Promise<LocalWorkLog> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const workLog: LocalWorkLog = {
      id: createClientId("worklog"),
      companyId: input.companyId,
      workerId: input.workerId,
      workDate: input.workDate,
      workUnit: input.workUnit,
      remark: toNullableText(input.remark),
      createdBy: input.currentUserId,
      updatedBy: input.currentUserId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      serverVersion: 0,
      syncStatus: SyncStatus.PENDING
    };

    await db.runAsync(
      `INSERT INTO work_logs (
        id,
        company_id,
        worker_id,
        work_date,
        work_unit,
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
        workLog.id,
        workLog.companyId,
        workLog.workerId,
        workLog.workDate,
        workLog.workUnit,
        workLog.remark,
        workLog.createdBy,
        workLog.updatedBy,
        workLog.createdAt,
        workLog.updatedAt,
        workLog.serverVersion,
        workLog.syncStatus
      ]
    );
    await enqueueWorkLogSyncOperation(db, {
      companyId: workLog.companyId,
      entityId: workLog.id,
      operation: "CREATE",
      payload: workLog,
      baseServerVersion: 0,
      now
    });
    notifyLocalMutation();

    return workLog;
  },

  async updateWorkLog(input: UpdateWorkLogInput): Promise<LocalWorkLog> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const nextWorkLog: LocalWorkLog = {
      ...input.workLog,
      workDate: input.workDate ?? input.workLog.workDate,
      workUnit: input.workUnit ?? input.workLog.workUnit,
      remark:
        input.remark !== undefined
          ? toNullableText(input.remark)
          : input.workLog.remark,
      updatedBy: input.currentUserId,
      updatedAt: now,
      syncStatus: SyncStatus.PENDING
    };

    await db.runAsync(
      `UPDATE work_logs
       SET work_date = ?,
           work_unit = ?,
           remark = ?,
           updated_by = ?,
           updated_at = ?,
           sync_status = ?
       WHERE id = ?`,
      [
        nextWorkLog.workDate,
        nextWorkLog.workUnit,
        nextWorkLog.remark,
        nextWorkLog.updatedBy,
        nextWorkLog.updatedAt,
        nextWorkLog.syncStatus,
        nextWorkLog.id
      ]
    );
    await enqueueWorkLogSyncOperation(db, {
      companyId: nextWorkLog.companyId,
      entityId: nextWorkLog.id,
      operation: "UPDATE",
      payload: nextWorkLog,
      baseServerVersion: input.workLog.serverVersion,
      now
    });
    notifyLocalMutation();

    return nextWorkLog;
  },

  async softDeleteWorkLog(
    workLog: LocalWorkLog,
    currentUserId: string
  ): Promise<LocalWorkLog> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const nextWorkLog: LocalWorkLog = {
      ...workLog,
      deletedAt: now,
      updatedBy: currentUserId,
      updatedAt: now,
      syncStatus: SyncStatus.PENDING
    };

    await db.runAsync(
      `UPDATE work_logs
       SET deleted_at = ?,
           updated_by = ?,
           updated_at = ?,
           sync_status = ?
       WHERE id = ?`,
      [
        nextWorkLog.deletedAt,
        nextWorkLog.updatedBy,
        nextWorkLog.updatedAt,
        nextWorkLog.syncStatus,
        nextWorkLog.id
      ]
    );
    await enqueueWorkLogSyncOperation(db, {
      companyId: workLog.companyId,
      entityId: workLog.id,
      operation: "DELETE",
      payload: nextWorkLog,
      baseServerVersion: workLog.serverVersion,
      now
    });
    notifyLocalMutation();

    return nextWorkLog;
  }
};
