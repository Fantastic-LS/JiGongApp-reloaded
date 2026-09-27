import * as SQLite from "expo-sqlite";
import {
  SyncStatus,
  type BackupMetadataRecordInput,
  type BackupSyncConflictRecordInput,
  type BackupSyncOperationRecordInput,
  type BackupWorkerRecordInput,
  type BackupWorkLogAuditEventRecordInput,
  type BackupWorkLogRecordInput,
  type LocalBackupFileInput
} from "@worklog/shared";

import type {
  BackupContext,
  BackupMetadataRow,
  BackupSyncConflictRow,
  BackupSyncOperationRow,
  BackupWorkerRow,
  BackupWorkLogAuditEventRow,
  BackupWorkLogRow,
  RestoreResult
} from "./types";

type BackupDataSnapshot = LocalBackupFileInput["data"];

type EntityCounts = Record<string, number>;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

function createClientId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function parseJsonRecord(value: string, label: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(value);

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label} 不是有效 JSON 对象`);
  }

  return parsed as Record<string, unknown>;
}

function normalizeBoolean(value: number | boolean): boolean {
  return value === true || value === 1;
}

function normalizeRestoredSyncStatus(status: SyncStatus): SyncStatus {
  if (status === SyncStatus.SYNCED || status === SyncStatus.CONFLICT) {
    return status;
  }

  return SyncStatus.LOCAL_ONLY;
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
        CREATE TABLE IF NOT EXISTS backup_metadata (
          id TEXT PRIMARY KEY NOT NULL,
          company_id TEXT,
          backup_version INTEGER NOT NULL,
          file_name TEXT,
          created_by TEXT,
          created_at TEXT NOT NULL,
          entity_counts TEXT NOT NULL,
          includes_pending_sync INTEGER NOT NULL DEFAULT 0,
          restore_status TEXT
        );
        CREATE INDEX IF NOT EXISTS backup_metadata_company_created_at_idx
          ON backup_metadata(company_id, created_at);
      `);
      return db;
    });
  }

  return databasePromise;
}

function mapSyncOperation(
  row: BackupSyncOperationRow
): BackupSyncOperationRecordInput {
  return {
    id: row.id,
    client_mutation_id: row.client_mutation_id,
    company_id: row.company_id,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    operation: row.operation,
    payload: parseJsonRecord(row.payload, `sync_operations.${row.id}.payload`),
    base_server_version: row.base_server_version,
    status: row.status,
    error_message: row.error_message,
    attempt_count: row.attempt_count,
    last_attempt_at: row.last_attempt_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function mapSyncConflict(row: BackupSyncConflictRow): BackupSyncConflictRecordInput {
  return {
    id: row.id,
    company_id: row.company_id,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    local_payload: parseJsonRecord(row.local_payload, `sync_conflicts.${row.id}.local_payload`),
    server_payload: parseJsonRecord(row.server_payload, `sync_conflicts.${row.id}.server_payload`),
    base_server_version: row.base_server_version,
    server_version: row.server_version,
    reason: row.reason,
    resolved_at: row.resolved_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function mapWorkLogAuditEvent(
  row: BackupWorkLogAuditEventRow
): BackupWorkLogAuditEventRecordInput {
  return {
    ...row,
    before_value: row.before_value
      ? (JSON.parse(row.before_value) as BackupWorkLogAuditEventRecordInput["before_value"])
      : null,
    after_value: row.after_value
      ? (JSON.parse(row.after_value) as BackupWorkLogAuditEventRecordInput["after_value"])
      : null
  };
}

function mapBackupMetadata(row: BackupMetadataRow): BackupMetadataRecordInput {
  return {
    id: row.id,
    company_id: row.company_id,
    backup_version: row.backup_version,
    file_name: row.file_name,
    created_by: row.created_by,
    created_at: row.created_at,
    entity_counts: parseJsonRecord(row.entity_counts, `backup_metadata.${row.id}.entity_counts`),
    includes_pending_sync: normalizeBoolean(row.includes_pending_sync),
    restore_status: row.restore_status
  };
}

async function insertBackupMetadata(
  db: SQLite.SQLiteDatabase,
  input: {
    id: string;
    companyId: string;
    fileName: string | null;
    createdBy: string;
    createdAt: string;
    entityCounts: EntityCounts;
    includesPendingSync: boolean;
    restoreStatus: string;
  }
): Promise<void> {
  await db.runAsync(
    `INSERT INTO backup_metadata (
      id,
      company_id,
      backup_version,
      file_name,
      created_by,
      created_at,
      entity_counts,
      includes_pending_sync,
      restore_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.companyId,
      2,
      input.fileName,
      input.createdBy,
      input.createdAt,
      JSON.stringify(input.entityCounts),
      input.includesPendingSync ? 1 : 0,
      input.restoreStatus
    ]
  );
}

async function insertWorker(
  db: SQLite.SQLiteDatabase,
  worker: BackupWorkerRecordInput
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
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      worker.id,
      worker.company_id,
      worker.name,
      worker.phone,
      worker.owner_member_id,
      worker.remark,
      worker.created_by,
      worker.updated_by,
      worker.created_at,
      worker.updated_at,
      worker.deleted_at,
      worker.server_version,
      normalizeRestoredSyncStatus(worker.sync_status)
    ]
  );
}

async function insertWorkLog(
  db: SQLite.SQLiteDatabase,
  workLog: BackupWorkLogRecordInput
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
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      workLog.id,
      workLog.company_id,
      workLog.worker_id,
      workLog.work_date,
      workLog.work_unit,
      workLog.remark,
      workLog.created_by,
      workLog.updated_by,
      workLog.created_at,
      workLog.updated_at,
      workLog.deleted_at,
      workLog.server_version,
      normalizeRestoredSyncStatus(workLog.sync_status)
    ]
  );
}

async function insertRestoredWorkLogAuditEvent(
  db: SQLite.SQLiteDatabase,
  event: BackupWorkLogAuditEventRecordInput
): Promise<void> {
  await db.runAsync(
    `INSERT INTO work_log_audit_events (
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
      event.company_id,
      event.work_log_id,
      event.batch_id,
      event.operator_id,
      event.target_worker_id,
      event.work_date,
      event.operation_type,
      event.before_value ? JSON.stringify(event.before_value) : null,
      event.after_value ? JSON.stringify(event.after_value) : null,
      event.reason,
      event.created_at
    ]
  );
}

async function insertSyncConflict(
  db: SQLite.SQLiteDatabase,
  conflict: BackupSyncConflictRecordInput
): Promise<void> {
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
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      conflict.id,
      conflict.company_id,
      conflict.entity_type,
      conflict.entity_id,
      JSON.stringify(conflict.local_payload),
      JSON.stringify(conflict.server_payload),
      conflict.base_server_version,
      conflict.server_version,
      conflict.reason,
      conflict.resolved_at,
      conflict.created_at,
      conflict.updated_at
    ]
  );
}

async function insertRestoredBackupMetadata(
  db: SQLite.SQLiteDatabase,
  metadata: BackupMetadataRecordInput
): Promise<void> {
  await db.runAsync(
    `INSERT INTO backup_metadata (
      id,
      company_id,
      backup_version,
      file_name,
      created_by,
      created_at,
      entity_counts,
      includes_pending_sync,
      restore_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      metadata.id,
      metadata.company_id,
      metadata.backup_version,
      metadata.file_name,
      metadata.created_by,
      metadata.created_at,
      JSON.stringify(metadata.entity_counts),
      metadata.includes_pending_sync ? 1 : 0,
      metadata.restore_status
    ]
  );
}

export const localBackupRepository = {
  async readBackupData(companyId: string): Promise<BackupDataSnapshot> {
    const db = await getDatabase();
    const workers = await db.getAllAsync<BackupWorkerRow>(
      "SELECT * FROM workers WHERE company_id = ? ORDER BY updated_at DESC",
      [companyId]
    );
    const workLogs = await db.getAllAsync<BackupWorkLogRow>(
      "SELECT * FROM work_logs WHERE company_id = ? ORDER BY work_date DESC, updated_at DESC",
      [companyId]
    );
    const workLogAuditEvents = await db.getAllAsync<BackupWorkLogAuditEventRow>(
      "SELECT * FROM work_log_audit_events WHERE company_id = ? ORDER BY created_at DESC",
      [companyId]
    );
    const syncOperations = await db.getAllAsync<BackupSyncOperationRow>(
      "SELECT * FROM sync_operations WHERE company_id = ? ORDER BY created_at ASC",
      [companyId]
    );
    const syncConflicts = await db.getAllAsync<BackupSyncConflictRow>(
      "SELECT * FROM sync_conflicts WHERE company_id = ? ORDER BY created_at DESC",
      [companyId]
    );
    const backupMetadata = await db.getAllAsync<BackupMetadataRow>(
      "SELECT * FROM backup_metadata WHERE company_id = ? ORDER BY created_at DESC",
      [companyId]
    );

    return {
      workers,
      workLogs,
      workLogAuditEvents: workLogAuditEvents.map(mapWorkLogAuditEvent),
      syncOperations: syncOperations.map(mapSyncOperation),
      syncConflicts: syncConflicts.map(mapSyncConflict),
      backupMetadata: backupMetadata.map(mapBackupMetadata)
    };
  },

  async recordBackupExport(
    context: BackupContext,
    fileName: string,
    entityCounts: EntityCounts,
    includesPendingSync: boolean
  ): Promise<string> {
    const db = await getDatabase();
    const id = createClientId("backup");

    await insertBackupMetadata(db, {
      id,
      companyId: context.companyId,
      fileName,
      createdBy: context.currentUserId,
      createdAt: new Date().toISOString(),
      entityCounts,
      includesPendingSync,
      restoreStatus: "EXPORTED"
    });

    return id;
  },

  async restoreLocalReplace(
    context: BackupContext,
    backup: LocalBackupFileInput
  ): Promise<RestoreResult> {
    const db = await getDatabase();
    const clearedRow = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM sync_operations WHERE company_id = ?",
      [context.companyId]
    );
    const clearedSyncOperations = clearedRow?.count ?? 0;
    const auditId = createClientId("restore");
    const now = new Date().toISOString();

    await db.execAsync("BEGIN TRANSACTION");
    try {
      await db.runAsync("DELETE FROM sync_operations WHERE company_id = ?", [
        context.companyId
      ]);
      await db.runAsync("DELETE FROM sync_conflicts WHERE company_id = ?", [
        context.companyId
      ]);
      await db.runAsync("DELETE FROM work_log_audit_events WHERE company_id = ?", [
        context.companyId
      ]);
      await db.runAsync("DELETE FROM work_logs WHERE company_id = ?", [
        context.companyId
      ]);
      await db.runAsync("DELETE FROM workers WHERE company_id = ?", [
        context.companyId
      ]);
      await db.runAsync("DELETE FROM backup_metadata WHERE company_id = ?", [
        context.companyId
      ]);

      for (const worker of backup.data.workers) {
        await insertWorker(db, worker);
      }

      for (const workLog of backup.data.workLogs) {
        await insertWorkLog(db, workLog);
      }

      for (const event of backup.data.workLogAuditEvents) {
        await insertRestoredWorkLogAuditEvent(db, event);
      }

      for (const conflict of backup.data.syncConflicts) {
        await insertSyncConflict(db, conflict);
      }

      for (const metadata of backup.data.backupMetadata) {
        await insertRestoredBackupMetadata(db, metadata);
      }

      await insertBackupMetadata(db, {
        id: auditId,
        companyId: context.companyId,
        fileName: null,
        createdBy: context.currentUserId,
        createdAt: now,
        entityCounts: {
          restoredWorkers: backup.data.workers.length,
          restoredWorkLogs: backup.data.workLogs.length,
          restoredWorkLogAuditEvents: backup.data.workLogAuditEvents.length,
          restoredSyncConflicts: backup.data.syncConflicts.length,
          skippedSyncOperations: backup.data.syncOperations.length,
          clearedSyncOperations
        },
        includesPendingSync: false,
        restoreStatus: "RESTORED_LOCAL_REPLACE_NO_CLOUD_PUSH"
      });

      await db.execAsync("COMMIT");
    } catch (error) {
      await db.execAsync("ROLLBACK");
      throw error;
    }

    return {
      restoredWorkers: backup.data.workers.length,
      restoredWorkLogs: backup.data.workLogs.length,
      restoredWorkLogAuditEvents: backup.data.workLogAuditEvents.length,
      restoredSyncConflicts: backup.data.syncConflicts.length,
      clearedSyncOperations,
      restoredBackupMetadata: backup.data.backupMetadata.length + 1,
      restoreAuditId: auditId
    };
  }
};
