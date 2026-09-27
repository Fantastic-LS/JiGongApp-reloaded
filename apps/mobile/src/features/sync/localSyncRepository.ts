import * as SQLite from "expo-sqlite";
import {
  SyncStatus,
  WorkUnit,
  type SyncEntityTypeInput,
  type SyncMutationInput,
  type SyncMutationResultInput
} from "@worklog/shared";

import type {
  LocalSyncOperation,
  LocalSyncConflict,
  LocalSyncSummary,
  PulledWorker,
  PulledWorkLogAuditEvent,
  PulledWorkLog,
  SyncOperationRow,
  SyncConflictResolution,
  SyncPullResponse
} from "./types";

type SyncMetadataRow = {
  company_id: string;
  last_pull_cursor: string | null;
  last_successful_sync_at: string | null;
  updated_at: string;
};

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

type SyncConflictRow = {
  id: string;
  company_id: string | null;
  entity_type: SyncEntityTypeInput;
  entity_id: string;
  local_payload: string;
  server_payload: string;
  base_server_version: number | null;
  server_version: number | null;
  reason: string;
  created_at: string;
};

type SyncableEntityType = "workers" | "work_logs";

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

function createClientId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function parseJsonRecord(value: string, label: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(value);

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label} 不是有效的 JSON 对象`);
  }

  return parsed as Record<string, unknown>;
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];

  if (typeof value !== "string") {
    throw new Error(`同步记录字段 ${key} 缺失或类型错误`);
  }

  return value;
}

function readNullableString(
  record: Record<string, unknown>,
  key: string
): string | null {
  const value = record[key];

  if (value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new Error(`同步记录字段 ${key} 缺失或类型错误`);
  }

  return value;
}

function readNumber(record: Record<string, unknown>, key: string): number {
  const value = record[key];

  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`同步记录字段 ${key} 缺失或类型错误`);
  }

  return value;
}

function readWorkUnit(record: Record<string, unknown>, key: string): WorkUnit {
  const value = readString(record, key);

  if (
    value !== WorkUnit.HALF_DAY &&
    value !== WorkUnit.FULL_DAY &&
    value !== WorkUnit.OVERTIME_HALF_DAY
  ) {
    throw new Error(`同步记录字段 ${key} 不是有效工日单位`);
  }

  return value;
}

function mapSyncOperation(row: SyncOperationRow): LocalSyncOperation {
  const payload = parseJsonRecord(row.payload, `sync_operations.${row.id}.payload`);

  return {
    id: row.id,
    clientMutationId: row.client_mutation_id,
    companyId: row.company_id ?? "",
    entityType: row.entity_type,
    entityId: row.entity_id,
    operation: row.operation,
    payload,
    baseServerVersion: row.base_server_version,
    status: row.status,
    errorMessage: row.error_message,
    attemptCount: row.attempt_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapSyncConflict(row: SyncConflictRow): LocalSyncConflict {
  return {
    id: row.id,
    companyId: row.company_id ?? "",
    entityType: row.entity_type,
    entityId: row.entity_id,
    localPayload: parseJsonRecord(row.local_payload, `sync_conflicts.${row.id}.local_payload`),
    serverPayload: parseJsonRecord(row.server_payload, `sync_conflicts.${row.id}.server_payload`),
    baseServerVersion: row.base_server_version,
    serverVersion: row.server_version,
    reason: row.reason,
    createdAt: row.created_at
  };
}

function workerRowToPayload(row: WorkerRow): Record<string, unknown> {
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

function workLogRowToPayload(row: WorkLogRow): Record<string, unknown> {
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

function publicWorkerFromRecord(record: Record<string, unknown>): PulledWorker {
  return {
    id: readString(record, "id"),
    companyId: readString(record, "companyId"),
    name: readString(record, "name"),
    phone: readNullableString(record, "phone"),
    ownerMemberId: readNullableString(record, "ownerMemberId"),
    remark: readNullableString(record, "remark"),
    createdBy: readString(record, "createdBy"),
    updatedBy: readString(record, "updatedBy"),
    createdAt: readString(record, "createdAt"),
    updatedAt: readString(record, "updatedAt"),
    deletedAt: readNullableString(record, "deletedAt"),
    serverVersion: readNumber(record, "serverVersion")
  };
}

function publicWorkLogFromRecord(record: Record<string, unknown>): PulledWorkLog {
  return {
    id: readString(record, "id"),
    companyId: readString(record, "companyId"),
    workerId: readString(record, "workerId"),
    workDate: readString(record, "workDate"),
    workUnit: readWorkUnit(record, "workUnit"),
    remark: readNullableString(record, "remark"),
    createdBy: readString(record, "createdBy"),
    updatedBy: readString(record, "updatedBy"),
    createdAt: readString(record, "createdAt"),
    updatedAt: readString(record, "updatedAt"),
    deletedAt: readNullableString(record, "deletedAt"),
    serverVersion: readNumber(record, "serverVersion")
  };
}

function resultServerRecord(
  result: SyncMutationResultInput
): Record<string, unknown> | null {
  return result.serverRecord && typeof result.serverRecord === "object"
    ? result.serverRecord
    : null;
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
        CREATE INDEX IF NOT EXISTS work_logs_company_date_idx
          ON work_logs(company_id, work_date);
        CREATE INDEX IF NOT EXISTS work_logs_worker_date_idx
          ON work_logs(worker_id, work_date);
        CREATE UNIQUE INDEX IF NOT EXISTS work_logs_worker_date_active_idx
          ON work_logs(worker_id, work_date)
          WHERE deleted_at IS NULL;
        CREATE TABLE IF NOT EXISTS work_log_audit_events (
          id TEXT PRIMARY KEY NOT NULL,
          company_id TEXT NOT NULL,
          work_log_id TEXT NOT NULL,
          batch_id TEXT,
          operator_id TEXT NOT NULL,
          target_worker_id TEXT NOT NULL,
          work_date TEXT NOT NULL,
          operation_type TEXT NOT NULL,
          before_value TEXT,
          after_value TEXT,
          reason TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS work_log_audit_company_date_idx
          ON work_log_audit_events(company_id, work_date);
        CREATE INDEX IF NOT EXISTS work_log_audit_worker_date_idx
          ON work_log_audit_events(target_worker_id, work_date);
        CREATE INDEX IF NOT EXISTS work_logs_sync_status_idx
          ON work_logs(sync_status);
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
        CREATE TABLE IF NOT EXISTS sync_conflicts (
          id TEXT PRIMARY KEY NOT NULL,
          company_id TEXT,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          local_payload TEXT NOT NULL,
          server_payload TEXT NOT NULL,
          base_server_version INTEGER,
          server_version INTEGER,
          reason TEXT NOT NULL,
          resolved_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS sync_conflicts_unresolved_idx
          ON sync_conflicts(resolved_at);
        CREATE INDEX IF NOT EXISTS sync_conflicts_entity_idx
          ON sync_conflicts(entity_type, entity_id);
        CREATE TABLE IF NOT EXISTS sync_metadata (
          company_id TEXT PRIMARY KEY NOT NULL,
          last_pull_cursor TEXT,
          last_successful_sync_at TEXT,
          updated_at TEXT NOT NULL
        );
      `);
      return db;
    });
  }

  return databasePromise;
}

async function ensureSyncMetadata(
  db: SQLite.SQLiteDatabase,
  companyId: string
): Promise<SyncMetadataRow> {
  const existing = await db.getFirstAsync<SyncMetadataRow>(
    "SELECT * FROM sync_metadata WHERE company_id = ? LIMIT 1",
    [companyId]
  );

  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO sync_metadata (
      company_id,
      last_pull_cursor,
      last_successful_sync_at,
      updated_at
    ) VALUES (?, NULL, NULL, ?)`,
    [companyId, now]
  );

  return {
    company_id: companyId,
    last_pull_cursor: null,
    last_successful_sync_at: null,
    updated_at: now
  };
}

async function updateEntitySyncStatus(
  db: SQLite.SQLiteDatabase,
  entityType: SyncEntityTypeInput,
  entityId: string,
  status: SyncStatus,
  serverVersion?: number | null
): Promise<void> {
  const tableName = entityType === "workers" ? "workers" : "work_logs";

  if (serverVersion !== undefined && serverVersion !== null) {
    await db.runAsync(
      `UPDATE ${tableName} SET sync_status = ?, server_version = ? WHERE id = ?`,
      [status, serverVersion, entityId]
    );
    return;
  }

  await db.runAsync(`UPDATE ${tableName} SET sync_status = ? WHERE id = ?`, [
    status,
    entityId
  ]);
}

async function insertSyncConflict(
  db: SQLite.SQLiteDatabase,
  input: {
    companyId: string;
    entityType: SyncEntityTypeInput;
    entityId: string;
    localPayload: Record<string, unknown>;
    serverPayload: Record<string, unknown>;
    baseServerVersion: number | null;
    serverVersion: number | null;
    reason: string;
  }
): Promise<void> {
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO sync_conflicts (
      id,
      company_id,
      entity_type,
      entity_id,
      local_payload,
      server_payload,
      base_server_version,
      server_version,
      reason,
      resolved_at,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    [
      createClientId("conflict"),
      input.companyId,
      input.entityType,
      input.entityId,
      JSON.stringify(input.localPayload),
      JSON.stringify(input.serverPayload),
      input.baseServerVersion,
      input.serverVersion,
      input.reason,
      now,
      now
    ]
  );
}

async function upsertPulledWorker(
  db: SQLite.SQLiteDatabase,
  worker: PulledWorker
): Promise<void> {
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
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      company_id = excluded.company_id,
      name = excluded.name,
      phone = excluded.phone,
      owner_member_id = excluded.owner_member_id,
      remark = excluded.remark,
      created_by = excluded.created_by,
      updated_by = excluded.updated_by,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      server_version = excluded.server_version,
      sync_status = excluded.sync_status`,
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
      worker.deletedAt,
      worker.serverVersion,
      SyncStatus.SYNCED
    ]
  );
}

async function upsertPulledWorkLog(
  db: SQLite.SQLiteDatabase,
  workLog: PulledWorkLog
): Promise<void> {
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
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      company_id = excluded.company_id,
      worker_id = excluded.worker_id,
      work_date = excluded.work_date,
      work_unit = excluded.work_unit,
      remark = excluded.remark,
      created_by = excluded.created_by,
      updated_by = excluded.updated_by,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      server_version = excluded.server_version,
      sync_status = excluded.sync_status`,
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
      workLog.deletedAt,
      workLog.serverVersion,
      SyncStatus.SYNCED
    ]
  );
}

async function insertPulledAuditEvent(
  db: SQLite.SQLiteDatabase,
  event: PulledWorkLogAuditEvent
): Promise<void> {
  await db.runAsync(
    `INSERT OR IGNORE INTO work_log_audit_events (
      id,
      company_id,
      work_log_id,
      batch_id,
      operator_id,
      target_worker_id,
      work_date,
      operation_type,
      before_value,
      after_value,
      reason,
      created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      event.id,
      event.companyId,
      event.workLogId,
      event.batchId,
      event.operatorId,
      event.targetWorkerId,
      event.workDate,
      event.operationType,
      event.beforeValue ? JSON.stringify(event.beforeValue) : null,
      event.afterValue ? JSON.stringify(event.afterValue) : null,
      event.reason,
      event.createdAt
    ]
  );
}

async function applyServerRecord(
  db: SQLite.SQLiteDatabase,
  entityType: SyncEntityTypeInput,
  record: Record<string, unknown>
): Promise<void> {
  if (entityType === "workers") {
    await upsertPulledWorker(db, publicWorkerFromRecord(record));
    return;
  }

  await upsertPulledWorkLog(db, publicWorkLogFromRecord(record));
}

async function loadLocalEntityPayload(
  db: SQLite.SQLiteDatabase,
  entityType: SyncableEntityType,
  entityId: string
): Promise<Record<string, unknown>> {
  if (entityType === "workers") {
    const row = await db.getFirstAsync<WorkerRow>(
      "SELECT * FROM workers WHERE id = ? LIMIT 1",
      [entityId]
    );

    return row ? workerRowToPayload(row) : {};
  }

  const row = await db.getFirstAsync<WorkLogRow>(
    "SELECT * FROM work_logs WHERE id = ? LIMIT 1",
    [entityId]
  );

  return row ? workLogRowToPayload(row) : {};
}

async function hasActiveLocalOperation(
  db: SQLite.SQLiteDatabase,
  input: {
    companyId: string;
    entityType: SyncableEntityType;
    entityId: string;
  }
): Promise<boolean> {
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM sync_operations
     WHERE company_id = ?
       AND entity_type = ?
       AND entity_id = ?
       AND status IN (?, ?, ?)`,
    [
      input.companyId,
      input.entityType,
      input.entityId,
      SyncStatus.PENDING,
      SyncStatus.FAILED,
      SyncStatus.CONFLICT
    ]
  );

  return (row?.count ?? 0) > 0;
}

async function applyPulledWorker(
  db: SQLite.SQLiteDatabase,
  worker: PulledWorker
): Promise<"applied" | "conflict"> {
  const hasActiveOperation = await hasActiveLocalOperation(db, {
    companyId: worker.companyId,
    entityType: "workers",
    entityId: worker.id
  });

  if (hasActiveOperation) {
    await updateEntitySyncStatus(
      db,
      "workers",
      worker.id,
      SyncStatus.CONFLICT,
      null
    );
    await insertSyncConflict(db, {
      companyId: worker.companyId,
      entityType: "workers",
      entityId: worker.id,
      localPayload: await loadLocalEntityPayload(db, "workers", worker.id),
      serverPayload: worker,
      baseServerVersion: null,
      serverVersion: worker.serverVersion,
      reason: "SERVER_CHANGED_WHILE_LOCAL_MUTATION_PENDING"
    });
    return "conflict";
  }

  await upsertPulledWorker(db, worker);
  return "applied";
}

async function applyPulledWorkLog(
  db: SQLite.SQLiteDatabase,
  workLog: PulledWorkLog
): Promise<"applied" | "conflict"> {
  const hasActiveOperation = await hasActiveLocalOperation(db, {
    companyId: workLog.companyId,
    entityType: "work_logs",
    entityId: workLog.id
  });

  if (hasActiveOperation) {
    await updateEntitySyncStatus(
      db,
      "work_logs",
      workLog.id,
      SyncStatus.CONFLICT,
      null
    );
    await insertSyncConflict(db, {
      companyId: workLog.companyId,
      entityType: "work_logs",
      entityId: workLog.id,
      localPayload: await loadLocalEntityPayload(db, "work_logs", workLog.id),
      serverPayload: workLog,
      baseServerVersion: null,
      serverVersion: workLog.serverVersion,
      reason: "SERVER_CHANGED_WHILE_LOCAL_MUTATION_PENDING"
    });
    return "conflict";
  }

  await upsertPulledWorkLog(db, workLog);
  return "applied";
}

export const localSyncRepository = {
  async getSummary(companyId: string): Promise<LocalSyncSummary> {
    const db = await getDatabase();
    const metadata = await ensureSyncMetadata(db, companyId);
    const pending = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM sync_operations WHERE company_id = ? AND status = ?",
      [companyId, SyncStatus.PENDING]
    );
    const failed = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM sync_operations WHERE company_id = ? AND status = ?",
      [companyId, SyncStatus.FAILED]
    );
    const conflicts = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM sync_conflicts WHERE company_id = ? AND resolved_at IS NULL",
      [companyId]
    );

    return {
      lastSuccessfulSyncAt: metadata.last_successful_sync_at,
      lastPullCursor: metadata.last_pull_cursor,
      pendingCount: pending?.count ?? 0,
      failedCount: failed?.count ?? 0,
      conflictCount: conflicts?.count ?? 0
    };
  },

  async listUnresolvedConflicts(companyId: string): Promise<LocalSyncConflict[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<SyncConflictRow>(
      `SELECT * FROM sync_conflicts
       WHERE company_id = ? AND resolved_at IS NULL
       ORDER BY created_at DESC`,
      [companyId]
    );
    return rows.map(mapSyncConflict);
  },

  async resolveConflict(
    companyId: string,
    conflictId: string,
    resolution: SyncConflictResolution
  ): Promise<void> {
    const db = await getDatabase();
    const conflictRow = await db.getFirstAsync<SyncConflictRow>(
      `SELECT * FROM sync_conflicts
       WHERE id = ? AND company_id = ? AND resolved_at IS NULL
       LIMIT 1`,
      [conflictId, companyId]
    );
    if (!conflictRow) {
      throw new Error("同步冲突不存在或已经处理");
    }
    const conflict = mapSyncConflict(conflictRow);
    const now = new Date().toISOString();
    const activeStatuses = [
      SyncStatus.PENDING,
      SyncStatus.FAILED,
      SyncStatus.CONFLICT
    ];

    if (
      resolution === "USE_SERVER" &&
      Object.keys(conflict.serverPayload).length === 0
    ) {
      throw new Error("服务端没有可用记录，不能选择使用云端数据");
    }

    await db.execAsync("BEGIN TRANSACTION");
    try {
      if (resolution === "KEEP_LOCAL") {
        const pending = await db.getFirstAsync<{ count: number }>(
          `SELECT COUNT(*) AS count FROM sync_operations
           WHERE company_id = ? AND entity_type = ? AND entity_id = ?
             AND status IN (?, ?, ?)`,
          [
            companyId,
            conflict.entityType,
            conflict.entityId,
            ...activeStatuses
          ]
        );
        if ((pending?.count ?? 0) === 0) {
          throw new Error("本地待处理变更已不存在，无法保留本地版本");
        }
        await db.runAsync(
          `UPDATE sync_operations
           SET status = ?, error_message = NULL, base_server_version = ?,
               updated_at = ?
           WHERE company_id = ? AND entity_type = ? AND entity_id = ?
             AND status IN (?, ?, ?)`,
          [
            SyncStatus.PENDING,
            conflict.serverVersion ?? 0,
            now,
            companyId,
            conflict.entityType,
            conflict.entityId,
            ...activeStatuses
          ]
        );
        await updateEntitySyncStatus(
          db,
          conflict.entityType,
          conflict.entityId,
          SyncStatus.PENDING,
          conflict.serverVersion
        );
      } else {
        await applyServerRecord(
          db,
          conflict.entityType,
          conflict.serverPayload
        );
        await db.runAsync(
          `UPDATE sync_operations
           SET status = ?, error_message = NULL, updated_at = ?
           WHERE company_id = ? AND entity_type = ? AND entity_id = ?
             AND status IN (?, ?, ?)`,
          [
            SyncStatus.SYNCED,
            now,
            companyId,
            conflict.entityType,
            conflict.entityId,
            ...activeStatuses
          ]
        );
      }

      await db.runAsync(
        `UPDATE sync_conflicts SET resolved_at = ?, updated_at = ? WHERE id = ?`,
        [now, now, conflictId]
      );
      await db.execAsync("COMMIT");
    } catch (error) {
      await db.execAsync("ROLLBACK");
      throw error;
    }
  },

  async listPushableOperations(
    companyId: string,
    limit = 25
  ): Promise<LocalSyncOperation[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<SyncOperationRow>(
      `SELECT *
       FROM sync_operations
       WHERE company_id = ?
         AND status IN (?, ?)
       ORDER BY created_at ASC
       LIMIT ?`,
      [companyId, SyncStatus.PENDING, SyncStatus.FAILED, limit]
    );

    return rows.map(mapSyncOperation).filter((operation) => operation.companyId);
  },

  async markOperationsNetworkFailed(
    operations: readonly LocalSyncOperation[],
    message: string
  ): Promise<void> {
    if (operations.length === 0) {
      return;
    }

    const db = await getDatabase();
    const now = new Date().toISOString();

    await db.execAsync("BEGIN TRANSACTION");
    try {
      for (const operation of operations) {
        await db.runAsync(
          `UPDATE sync_operations
           SET status = ?,
               error_message = ?,
               attempt_count = attempt_count + 1,
               last_attempt_at = ?,
               updated_at = ?
           WHERE id = ?`,
          [SyncStatus.FAILED, message, now, now, operation.id]
        );
        await updateEntitySyncStatus(
          db,
          operation.entityType,
          operation.entityId,
          SyncStatus.FAILED,
          null
        );
      }

      await db.execAsync("COMMIT");
    } catch (error) {
      await db.execAsync("ROLLBACK");
      throw error;
    }
  },

  async applyPushResults(
    operations: readonly LocalSyncOperation[],
    results: readonly SyncMutationResultInput[]
  ): Promise<void> {
    if (results.length === 0) {
      return;
    }

    const db = await getDatabase();
    const now = new Date().toISOString();
    const operationByMutationId = new Map(
      operations.map((operation) => [operation.clientMutationId, operation])
    );

    await db.execAsync("BEGIN TRANSACTION");
    try {
      for (const result of results) {
        const operation = operationByMutationId.get(result.clientMutationId);

        if (!operation) {
          continue;
        }

        if (result.status === "APPLIED" || result.status === "DUPLICATE") {
          await db.runAsync(
            `UPDATE sync_operations
             SET status = ?,
                 error_message = NULL,
                 attempt_count = attempt_count + 1,
                 last_attempt_at = ?,
                 updated_at = ?
             WHERE id = ?`,
            [SyncStatus.SYNCED, now, now, operation.id]
          );

          const serverRecord = resultServerRecord(result);

          if (serverRecord) {
            await applyServerRecord(db, result.entityType, serverRecord);
          } else {
            await updateEntitySyncStatus(
              db,
              result.entityType,
              result.entityId,
              SyncStatus.SYNCED,
              result.serverVersion
            );
          }
          continue;
        }

        if (result.status === "CONFLICT") {
          const serverRecord = resultServerRecord(result) ?? {};
          await db.runAsync(
            `UPDATE sync_operations
             SET status = ?,
                 error_message = ?,
                 attempt_count = attempt_count + 1,
                 last_attempt_at = ?,
                 updated_at = ?
             WHERE id = ?`,
            [
              SyncStatus.CONFLICT,
              result.errorMessage ?? "同步冲突，需要人工处理",
              now,
              now,
              operation.id
            ]
          );
          await updateEntitySyncStatus(
            db,
            result.entityType,
            result.entityId,
            SyncStatus.CONFLICT,
            null
          );
          await insertSyncConflict(db, {
            companyId: operation.companyId,
            entityType: result.entityType,
            entityId: result.entityId,
            localPayload: operation.payload,
            serverPayload: serverRecord,
            baseServerVersion: operation.baseServerVersion ?? null,
            serverVersion: result.serverVersion,
            reason: result.errorCode ?? "SYNC_CONFLICT"
          });
          continue;
        }

        await db.runAsync(
          `UPDATE sync_operations
           SET status = ?,
               error_message = ?,
               attempt_count = attempt_count + 1,
               last_attempt_at = ?,
               updated_at = ?
           WHERE id = ?`,
          [
            SyncStatus.FAILED,
            result.errorMessage ?? "同步失败",
            now,
            now,
            operation.id
          ]
        );
        await updateEntitySyncStatus(
          db,
          result.entityType,
          result.entityId,
          SyncStatus.FAILED,
          null
        );
      }

      await db.execAsync("COMMIT");
    } catch (error) {
      await db.execAsync("ROLLBACK");
      throw error;
    }
  },

  async applyPull(
    companyId: string,
    response: SyncPullResponse
  ): Promise<{ appliedWorkers: number; appliedWorkLogs: number; conflicts: number }> {
    const db = await getDatabase();
    let appliedWorkers = 0;
    let appliedWorkLogs = 0;
    let conflicts = 0;

    await db.execAsync("BEGIN TRANSACTION");
    try {
      for (const worker of response.workers) {
        const result = await applyPulledWorker(db, worker);

        if (result === "conflict") {
          conflicts += 1;
        } else {
          appliedWorkers += 1;
        }
      }

      for (const workLog of response.workLogs) {
        const result = await applyPulledWorkLog(db, workLog);

        if (result === "conflict") {
          conflicts += 1;
        } else {
          appliedWorkLogs += 1;
        }
      }

      for (const event of response.workLogAuditEvents ?? []) {
        await insertPulledAuditEvent(db, event);
      }

      await db.runAsync(
        `INSERT INTO sync_metadata (
          company_id,
          last_pull_cursor,
          last_successful_sync_at,
          updated_at
        ) VALUES (?, ?, ?, ?)
        ON CONFLICT(company_id) DO UPDATE SET
          last_pull_cursor = excluded.last_pull_cursor,
          last_successful_sync_at = excluded.last_successful_sync_at,
          updated_at = excluded.updated_at`,
        [companyId, response.nextCursor, response.serverTime, response.serverTime]
      );

      await db.execAsync("COMMIT");
    } catch (error) {
      await db.execAsync("ROLLBACK");
      throw error;
    }

    return {
      appliedWorkers,
      appliedWorkLogs,
      conflicts
    };
  },

  async getLastPullCursor(companyId: string): Promise<string | null> {
    const db = await getDatabase();
    const metadata = await ensureSyncMetadata(db, companyId);
    return metadata.last_pull_cursor;
  },

  toPushMutation(operation: LocalSyncOperation): SyncMutationInput {
    return {
      clientMutationId: operation.clientMutationId,
      companyId: operation.companyId,
      entityType: operation.entityType,
      entityId: operation.entityId,
      operation: operation.operation,
      payload: operation.payload,
      baseServerVersion: operation.baseServerVersion
    };
  }
};
