import {
  canPerformFullBackupRestore,
  localBackupFileSchema,
  SyncStatus,
  type LocalBackupFileInput
} from "@worklog/shared";

import { localBackupRepository } from "./localBackupRepository";
import type {
  BackupCompanyMemberSnapshot,
  BackupContext,
  BackupPreview,
  LocalBackupExportResult,
  ParsedBackupResult,
  RestoreResult
} from "./types";

function assertBackupPermission(context: BackupContext): void {
  if (!canPerformFullBackupRestore(context.role)) {
    throw new Error("当前角色无权执行完整备份或恢复");
  }
}

function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .replace(/[^\p{L}\p{N}-]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function createBackupFileName(companyName: string, createdAt: string): string {
  const dateSegment = createdAt.slice(0, 10);
  const timeSegment = createdAt.slice(11, 19).replace(/:/g, "");
  const companySegment = sanitizeFileSegment(companyName) || "company";

  return `worklog-backup-${companySegment}-${dateSegment}-${timeSegment}.json`;
}

function countPendingSyncOperations(backup: LocalBackupFileInput): number {
  return backup.data.syncOperations.filter(
    (operation) =>
      operation.status === SyncStatus.PENDING ||
      operation.status === SyncStatus.FAILED ||
      operation.status === SyncStatus.CONFLICT
  ).length;
}

function buildPreview(backup: LocalBackupFileInput): BackupPreview {
  const workDates = backup.data.workLogs.map((workLog) => workLog.work_date).sort();

  return {
    fileVersion: backup.version,
    createdAt: backup.createdAt,
    companyId: backup.company.id,
    companyName: backup.company.name,
    workerCount: backup.data.workers.length,
    workLogCount: backup.data.workLogs.length,
    workLogAuditEventCount: backup.data.workLogAuditEvents.length,
    syncOperationCount: backup.data.syncOperations.length,
    syncConflictCount: backup.data.syncConflicts.length,
    backupMetadataCount: backup.data.backupMetadata.length,
    pendingSyncOperationCount: countPendingSyncOperations(backup),
    earliestWorkDate: workDates[0] ?? null,
    latestWorkDate: workDates.at(-1) ?? null,
    restoreMode: backup.restoreMode
  };
}

function createEntityCounts(preview: BackupPreview): Record<string, number> {
  return {
    workers: preview.workerCount,
    workLogs: preview.workLogCount,
    workLogAuditEvents: preview.workLogAuditEventCount,
    syncOperations: preview.syncOperationCount,
    syncConflicts: preview.syncConflictCount,
    backupMetadata: preview.backupMetadataCount
  };
}

function parseBackupJson(content: string): unknown {
  try {
    return JSON.parse(content.trim());
  } catch {
    throw new Error("备份内容不是有效 JSON，请确认粘贴的是完整备份文件内容");
  }
}

function assertInternalCompanyScope(backup: LocalBackupFileInput): void {
  const companyId = backup.company.id;
  const hasOutOfScopeRecord =
    backup.data.workers.some((worker) => worker.company_id !== companyId) ||
    backup.data.workLogs.some((workLog) => workLog.company_id !== companyId) ||
    backup.data.workLogAuditEvents.some((event) => event.company_id !== companyId) ||
    backup.data.syncOperations.some(
      (operation) => operation.company_id !== companyId
    ) ||
    backup.data.syncConflicts.some((conflict) => conflict.company_id !== companyId) ||
    backup.data.backupMetadata.some(
      (metadata) => metadata.company_id !== companyId
    );

  if (hasOutOfScopeRecord) {
    throw new Error("备份文件包含跨公司数据，已阻止恢复");
  }
}

export const backupService = {
  async exportLocalBackup(
    context: BackupContext,
    members: readonly BackupCompanyMemberSnapshot[]
  ): Promise<LocalBackupExportResult> {
    assertBackupPermission(context);

    const createdAt = new Date().toISOString();
    const fileName = createBackupFileName(context.companyName, createdAt);
    const firstSnapshot = await localBackupRepository.readBackupData(context.companyId);
    const draftBackup = localBackupFileSchema.parse({
      format: "worklog-local-backup",
      version: 2,
      createdAt,
      restoreMode: "LOCAL_REPLACE_NO_CLOUD_PUSH",
      app: {
        name: "worklog-platform",
        schemaVersion: 2
      },
      company: {
        id: context.companyId,
        name: context.companyName
      },
      members,
      metadata: {
        exportedByUserId: context.currentUserId,
        exportedByMemberId: context.currentMemberId,
        exportedByRole: context.role,
        excludesCredentials: true
      },
      data: firstSnapshot
    });
    const draftPreview = buildPreview(draftBackup);

    await localBackupRepository.recordBackupExport(
      context,
      fileName,
      createEntityCounts(draftPreview),
      draftPreview.pendingSyncOperationCount > 0
    );

    const finalSnapshot = await localBackupRepository.readBackupData(context.companyId);
    const backup = localBackupFileSchema.parse({
      ...draftBackup,
      data: finalSnapshot
    });
    const preview = buildPreview(backup);

    return {
      fileName,
      mimeType: "application/json",
      content: JSON.stringify(backup, null, 2),
      preview
    };
  },

  parseBackupContent(content: string): ParsedBackupResult {
    const parsed = parseBackupJson(content);
    const result = localBackupFileSchema.safeParse(parsed);

    if (!result.success) {
      const message = result.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
        .join("；");
      throw new Error(`备份结构校验失败：${message}`);
    }

    assertInternalCompanyScope(result.data);

    return {
      backup: result.data,
      preview: buildPreview(result.data)
    };
  },

  async restoreLocalBackup(
    context: BackupContext,
    backup: LocalBackupFileInput
  ): Promise<RestoreResult> {
    assertBackupPermission(context);

    if (backup.company.id !== context.companyId) {
      throw new Error("备份所属公司与当前公司不一致，已阻止跨公司恢复");
    }

    assertInternalCompanyScope(backup);

    return localBackupRepository.restoreLocalReplace(context, backup);
  }
};
