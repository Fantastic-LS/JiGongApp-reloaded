import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";

import {
  SyncStatus,
  type BackupMetadataRecordInput,
  type BackupSyncConflictRecordInput,
  type BackupSyncOperationRecordInput,
  type BackupWorkLogAuditEventRecordInput,
  type BackupWorkLogRecordInput,
  type BackupWorkerRecordInput,
  type LocalBackupFileInput
} from "@worklog/shared";

import {
  createApiDatabaseClientFromEnv,
  type ApiDatabaseClient
} from "../../db/client.js";
import {
  backupMetadata as backupMetadataTable,
  syncConflicts as syncConflictsTable,
  syncOperations as syncOperationsTable,
  workLogAuditEvents as workLogAuditEventsTable,
  workLogs as workLogsTable,
  workers as workersTable
} from "../../db/schema.js";
import { syncRepository } from "../sync/repository.js";
import {
  workLogsRepository,
  type WorkLogAuditRecord
} from "../work-logs/repository.js";
import { workersRepository } from "../workers/repository.js";

export type BackupDataSnapshot = LocalBackupFileInput["data"];

export type RestoreResult = {
  restoredWorkers: number;
  restoredWorkLogs: number;
  restoredWorkLogAuditEvents: number;
  restoredSyncConflicts: number;
  clearedSyncOperations: number;
  restoredBackupMetadata: number;
  restoreAuditId: string;
};

export type BackupsRepository = {
  readBackupData(companyId: string): Promise<BackupDataSnapshot>;
  recordBackupExport(input: {
    companyId: string;
    fileName: string;
    currentUserId: string;
    entityCounts: Record<string, number>;
    includesPendingSync: boolean;
  }): Promise<string>;
  restoreServerReplace(input: {
    companyId: string;
    currentUserId: string;
    backup: LocalBackupFileInput;
  }): Promise<RestoreResult>;
  resetForTests(): Promise<void>;
};

const memoryBackupMetadataByCompany = new Map<string, BackupMetadataRecordInput[]>();

function mapWorker(row: typeof workersTable.$inferSelect): BackupWorkerRecordInput {
  return {
    id: row.id,
    company_id: row.companyId,
    name: row.name,
    phone: row.phone,
    owner_member_id: row.ownerMemberId,
    remark: row.remark,
    created_by: row.createdBy,
    updated_by: row.updatedBy,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
    deleted_at: row.deletedAt?.toISOString() ?? null,
    server_version: row.serverVersion,
    sync_status: SyncStatus.SYNCED
  };
}

function mapWorkLog(row: typeof workLogsTable.$inferSelect): BackupWorkLogRecordInput {
  return {
    id: row.id,
    company_id: row.companyId,
    worker_id: row.workerId,
    work_date: row.workDate,
    work_unit: row.workUnit,
    remark: row.remark,
    created_by: row.createdBy,
    updated_by: row.updatedBy,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
    deleted_at: row.deletedAt?.toISOString() ?? null,
    server_version: row.serverVersion,
    sync_status: SyncStatus.SYNCED
  };
}

function mapAuditEvent(
  row: typeof workLogAuditEventsTable.$inferSelect
): BackupWorkLogAuditEventRecordInput {
  return {
    id: row.id,
    company_id: row.companyId,
    work_log_id: row.workLogId,
    batch_id: row.batchId,
    operator_id: row.operatorId,
    target_worker_id: row.targetWorkerId,
    work_date: row.workDate,
    operation_type: row.operationType,
    before_value: row.beforeValue as BackupWorkLogAuditEventRecordInput["before_value"],
    after_value: row.afterValue as BackupWorkLogAuditEventRecordInput["after_value"],
    reason: row.reason,
    created_at: row.createdAt.toISOString()
  };
}

function restoreAuditEvent(
  event: BackupWorkLogAuditEventRecordInput
): WorkLogAuditRecord {
  return {
    id: event.id,
    companyId: event.company_id,
    workLogId: event.work_log_id,
    batchId: event.batch_id,
    operatorId: event.operator_id,
    targetWorkerId: event.target_worker_id,
    workDate: event.work_date,
    operationType: event.operation_type,
    beforeValue: event.before_value,
    afterValue: event.after_value,
    reason: event.reason,
    createdAt: new Date(event.created_at)
  };
}

function mapSyncOperation(
  row: typeof syncOperationsTable.$inferSelect
): BackupSyncOperationRecordInput {
  return {
    id: row.id,
    client_mutation_id: row.clientMutationId,
    company_id: row.companyId,
    entity_type: row.entityType,
    entity_id: row.entityId,
    operation: row.operation,
    payload: row.payload,
    base_server_version: row.baseServerVersion,
    status: row.status,
    error_message: row.errorMessage,
    attempt_count: row.processedAt ? 1 : 0,
    last_attempt_at: row.processedAt?.toISOString() ?? null,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString()
  };
}

function mapSyncConflict(
  row: typeof syncConflictsTable.$inferSelect
): BackupSyncConflictRecordInput {
  return {
    id: row.id,
    company_id: row.companyId,
    entity_type: row.entityType,
    entity_id: row.entityId,
    local_payload: row.localPayload,
    server_payload: row.serverPayload,
    base_server_version: row.baseServerVersion,
    server_version: row.serverVersion,
    reason: row.reason,
    resolved_at: row.resolvedAt?.toISOString() ?? null,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString()
  };
}

function mapBackupMetadata(
  row: typeof backupMetadataTable.$inferSelect
): BackupMetadataRecordInput {
  return {
    id: row.id,
    company_id: row.companyId,
    backup_version: row.backupVersion,
    file_name: row.storageKey ?? null,
    created_by: row.createdBy,
    created_at: row.createdAt.toISOString(),
    entity_counts: row.entityCounts,
    includes_pending_sync: row.includesPendingSync,
    restore_status: row.restoreStatus ?? null
  };
}

export function createMemoryBackupsRepository(): BackupsRepository {
  return {
    async readBackupData(companyId: string): Promise<BackupDataSnapshot> {
      const [workers, workLogs] = await Promise.all([
        workersRepository.listCompanyWorkersForSync(companyId),
        workLogsRepository.listCompanyWorkLogsForSync(companyId)
      ]);

      return {
        workers: workers.map(mapWorker),
        workLogs: workLogs.map(mapWorkLog),
        workLogAuditEvents: (await workLogsRepository.listWorkLogAuditEvents(companyId)).map(
          (event) => ({
            id: event.id,
            company_id: event.companyId,
            work_log_id: event.workLogId,
            batch_id: event.batchId,
            operator_id: event.operatorId,
            target_worker_id: event.targetWorkerId,
            work_date: event.workDate,
            operation_type: event.operationType,
            before_value: event.beforeValue,
            after_value: event.afterValue,
            reason: event.reason,
            created_at: event.createdAt.toISOString()
          })
        ),
        syncOperations: [],
        syncConflicts: [],
        backupMetadata: memoryBackupMetadataByCompany.get(companyId) ?? []
      };
    },

    async recordBackupExport(input: {
      companyId: string;
      fileName: string;
      currentUserId: string;
      entityCounts: Record<string, number>;
      includesPendingSync: boolean;
    }): Promise<string> {
      const id = randomUUID();
      const items = memoryBackupMetadataByCompany.get(input.companyId) ?? [];

      items.unshift({
        id,
        company_id: input.companyId,
        backup_version: 2,
        file_name: input.fileName,
        created_by: input.currentUserId,
        created_at: new Date().toISOString(),
        entity_counts: input.entityCounts,
        includes_pending_sync: input.includesPendingSync,
        restore_status: "EXPORTED"
      });
      memoryBackupMetadataByCompany.set(input.companyId, items);
      return id;
    },

    async restoreServerReplace(input: {
      companyId: string;
      currentUserId: string;
      backup: LocalBackupFileInput;
    }): Promise<RestoreResult> {
      const { companyId, currentUserId, backup } = input;
      const restoreAuditId = randomUUID();

      await syncRepository.resetForTests();
      await workLogsRepository.resetForTests();
      await workersRepository.resetForTests();

      for (const worker of backup.data.workers) {
        await workersRepository.createWorkerFromSync({
          id: worker.id,
          companyId: worker.company_id,
          name: worker.name,
          phone: worker.phone,
          ownerMemberId: worker.owner_member_id,
          remark: worker.remark,
          createdBy: worker.created_by,
          updatedBy: worker.updated_by,
          createdAt: new Date(worker.created_at),
          updatedAt: new Date(worker.updated_at),
          deletedAt: worker.deleted_at ? new Date(worker.deleted_at) : null
        });
      }

      for (const workLog of backup.data.workLogs) {
        await workLogsRepository.createWorkLogFromSync({
          id: workLog.id,
          companyId: workLog.company_id,
          workerId: workLog.worker_id,
          workDate: workLog.work_date,
          workUnit: workLog.work_unit,
          remark: workLog.remark,
          createdBy: workLog.created_by,
          updatedBy: workLog.updated_by,
          createdAt: new Date(workLog.created_at),
          updatedAt: new Date(workLog.updated_at),
          deletedAt: workLog.deleted_at ? new Date(workLog.deleted_at) : null,
          auditEvent: {
            id: randomUUID(),
            batchId: null,
            reason: null
          }
        });
      }
      await workLogsRepository.replaceCompanyAuditEvents(
        companyId,
        backup.data.workLogAuditEvents.map(restoreAuditEvent)
      );

      memoryBackupMetadataByCompany.set(companyId, [
        {
          id: restoreAuditId,
          company_id: companyId,
          backup_version: 2,
          file_name: null,
          created_by: currentUserId,
          created_at: new Date().toISOString(),
          entity_counts: {
            restoredWorkers: backup.data.workers.length,
            restoredWorkLogs: backup.data.workLogs.length,
            restoredWorkLogAuditEvents: backup.data.workLogAuditEvents.length,
            ignoredSyncOperations: backup.data.syncOperations.length,
            ignoredSyncConflicts: backup.data.syncConflicts.length,
            clearedSyncOperations: 0
          },
          includes_pending_sync: false,
          restore_status: "RESTORED_SERVER_REPLACE"
        }
      ]);

      return {
        restoredWorkers: backup.data.workers.length,
        restoredWorkLogs: backup.data.workLogs.length,
        restoredWorkLogAuditEvents: backup.data.workLogAuditEvents.length,
        restoredSyncConflicts: 0,
        clearedSyncOperations: 0,
        restoredBackupMetadata: 1,
        restoreAuditId
      };
    },

    async resetForTests(): Promise<void> {
      memoryBackupMetadataByCompany.clear();
    }
  };
}

export function createPostgresBackupsRepository(
  client: ApiDatabaseClient = createApiDatabaseClientFromEnv()
): BackupsRepository {
  const db = client.db;

  return {
    async readBackupData(companyId: string): Promise<BackupDataSnapshot> {
      const [workers, workLogs, auditEvents, syncOperations, syncConflicts, backupMetadata] =
        await Promise.all([
          db
            .select()
            .from(workersTable)
            .where(eq(workersTable.companyId, companyId))
            .orderBy(sql`${workersTable.updatedAt} desc`),
          db
            .select()
            .from(workLogsTable)
            .where(eq(workLogsTable.companyId, companyId))
            .orderBy(sql`${workLogsTable.workDate} desc`, sql`${workLogsTable.updatedAt} desc`),
          db
            .select()
            .from(workLogAuditEventsTable)
            .where(eq(workLogAuditEventsTable.companyId, companyId))
            .orderBy(sql`${workLogAuditEventsTable.createdAt} desc`),
          db
            .select()
            .from(syncOperationsTable)
            .where(eq(syncOperationsTable.companyId, companyId))
            .orderBy(syncOperationsTable.createdAt),
          db
            .select()
            .from(syncConflictsTable)
            .where(eq(syncConflictsTable.companyId, companyId))
            .orderBy(sql`${syncConflictsTable.createdAt} desc`),
          db
            .select()
            .from(backupMetadataTable)
            .where(eq(backupMetadataTable.companyId, companyId))
            .orderBy(sql`${backupMetadataTable.createdAt} desc`)
        ]);

      return {
        workers: workers.map(mapWorker),
        workLogs: workLogs.map(mapWorkLog),
        workLogAuditEvents: auditEvents.map(mapAuditEvent),
        syncOperations: syncOperations.map(mapSyncOperation),
        syncConflicts: syncConflicts.map(mapSyncConflict),
        backupMetadata: backupMetadata.map(mapBackupMetadata)
      };
    },

    async recordBackupExport(input: {
      companyId: string;
      fileName: string;
      currentUserId: string;
      entityCounts: Record<string, number>;
      includesPendingSync: boolean;
    }): Promise<string> {
      const id = randomUUID();
      const now = new Date();

      await db.insert(backupMetadataTable).values({
        id,
        companyId: input.companyId,
        backupVersion: 2,
        storageKey: input.fileName,
        createdBy: input.currentUserId,
        createdAt: now,
        entityCounts: input.entityCounts,
        includesPendingSync: input.includesPendingSync,
        restoreStatus: "EXPORTED"
      });

      return id;
    },

    async restoreServerReplace(input: {
      companyId: string;
      currentUserId: string;
      backup: LocalBackupFileInput;
    }): Promise<RestoreResult> {
      const { companyId, currentUserId, backup } = input;
      const now = new Date();
      const restoreAuditId = randomUUID();

      return db.transaction(async (tx) => {
        const existingSyncOperations = await tx
          .select({ count: sql<number>`count(*)` })
          .from(syncOperationsTable)
          .where(eq(syncOperationsTable.companyId, companyId));
        const clearedSyncOperations = existingSyncOperations[0]?.count ?? 0;

        await tx.delete(syncOperationsTable).where(eq(syncOperationsTable.companyId, companyId));
        await tx.delete(syncConflictsTable).where(eq(syncConflictsTable.companyId, companyId));
        await tx.delete(workLogAuditEventsTable).where(eq(workLogAuditEventsTable.companyId, companyId));
        await tx.delete(workLogsTable).where(eq(workLogsTable.companyId, companyId));
        await tx.delete(workersTable).where(eq(workersTable.companyId, companyId));
        await tx.delete(backupMetadataTable).where(eq(backupMetadataTable.companyId, companyId));

        for (const worker of backup.data.workers) {
          await tx.insert(workersTable).values({
            id: worker.id,
            companyId: worker.company_id,
            name: worker.name,
            phone: worker.phone,
            ownerMemberId: worker.owner_member_id,
            remark: worker.remark,
            createdBy: worker.created_by,
            updatedBy: worker.updated_by,
            createdAt: new Date(worker.created_at),
            updatedAt: new Date(worker.updated_at),
            deletedAt: worker.deleted_at ? new Date(worker.deleted_at) : null,
            serverVersion: worker.server_version
          });
        }

        for (const workLog of backup.data.workLogs) {
          await tx.insert(workLogsTable).values({
            id: workLog.id,
            companyId: workLog.company_id,
            workerId: workLog.worker_id,
            workDate: workLog.work_date,
            workUnit: workLog.work_unit,
            remark: workLog.remark,
            createdBy: workLog.created_by,
            updatedBy: workLog.updated_by,
            createdAt: new Date(workLog.created_at),
            updatedAt: new Date(workLog.updated_at),
            deletedAt: workLog.deleted_at ? new Date(workLog.deleted_at) : null,
            serverVersion: workLog.server_version
          });
        }

        for (const event of backup.data.workLogAuditEvents) {
          await tx.insert(workLogAuditEventsTable).values({
            id: event.id,
            companyId: event.company_id,
            workLogId: event.work_log_id,
            batchId: event.batch_id,
            operatorId: event.operator_id,
            targetWorkerId: event.target_worker_id,
            workDate: event.work_date,
            operationType: event.operation_type,
            beforeValue: event.before_value,
            afterValue: event.after_value,
            reason: event.reason,
            createdAt: new Date(event.created_at)
          });
        }

        await tx.insert(backupMetadataTable).values({
          id: restoreAuditId,
          companyId,
          backupVersion: 2,
          storageKey: null,
          createdBy: currentUserId,
          createdAt: now,
          entityCounts: {
            restoredWorkers: backup.data.workers.length,
            restoredWorkLogs: backup.data.workLogs.length,
            restoredWorkLogAuditEvents: backup.data.workLogAuditEvents.length,
            ignoredSyncOperations: backup.data.syncOperations.length,
            ignoredSyncConflicts: backup.data.syncConflicts.length,
            clearedSyncOperations
          },
          includesPendingSync: false,
          restoreStatus: "RESTORED_SERVER_REPLACE"
        });

        return {
          restoredWorkers: backup.data.workers.length,
          restoredWorkLogs: backup.data.workLogs.length,
          restoredWorkLogAuditEvents: backup.data.workLogAuditEvents.length,
          restoredSyncConflicts: 0,
          clearedSyncOperations,
          restoredBackupMetadata: 1,
          restoreAuditId
        };
      });
    },

    async resetForTests(): Promise<void> {
      await db.delete(backupMetadataTable);
    }
  };
}

export function createDefaultBackupsRepository(): BackupsRepository {
  if (process.env.BUSINESS_REPOSITORY_MODE === "postgres") {
    return createPostgresBackupsRepository();
  }

  return createMemoryBackupsRepository();
}

export const backupsRepository = createDefaultBackupsRepository();
