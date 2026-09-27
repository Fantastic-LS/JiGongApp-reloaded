import {
  canPerformFullBackupRestore,
  localBackupFileSchema,
  SyncStatus,
  type BackupExportRequestInput,
  type BackupPreviewRequestInput,
  type BackupRestoreRequestInput,
  type LocalBackupFileInput,
  type Role
} from "@worklog/shared";

import { ApiError } from "../_shared/apiErrors.js";
import type { AuthenticatedUser } from "../auth/service.js";
import {
  companiesRepository,
  type CompanyMemberRecord,
  type CompanyRepository
} from "../companies/repository.js";
import {
  backupsRepository,
  type BackupsRepository,
  type RestoreResult
} from "./repository.js";

type BackupPreview = {
  fileVersion: number;
  createdAt: string;
  companyId: string;
  companyName: string;
  workerCount: number;
  workLogCount: number;
  syncOperationCount: number;
  syncConflictCount: number;
  backupMetadataCount: number;
  pendingSyncOperationCount: number;
  earliestWorkDate: string | null;
  latestWorkDate: string | null;
  restoreMode: "LOCAL_REPLACE_NO_CLOUD_PUSH";
};

type BackupCompanyMemberSnapshot = {
  id: string;
  companyId: string;
  userId: string;
  phone: string;
  role: Role;
  joinedAt: string;
};

type BackupExportResult = {
  fileName: string;
  mimeType: "application/json";
  content: string;
  preview: BackupPreview;
  auditId: string;
};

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
    syncOperationCount: backup.data.syncOperations.length,
    syncConflictCount: backup.data.syncConflicts.length,
    backupMetadataCount: backup.data.backupMetadata.length,
    pendingSyncOperationCount: countPendingSyncOperations(backup),
    earliestWorkDate: workDates[0] ?? null,
    latestWorkDate: workDates.at(-1) ?? null,
    restoreMode: backup.restoreMode
  };
}

function assertInternalCompanyScope(backup: LocalBackupFileInput): void {
  const companyId = backup.company.id;
  const hasOutOfScopeRecord =
    backup.data.workers.some((worker) => worker.company_id !== companyId) ||
    backup.data.workLogs.some((workLog) => workLog.company_id !== companyId) ||
    backup.data.syncOperations.some((operation) => operation.company_id !== companyId) ||
    backup.data.syncConflicts.some((conflict) => conflict.company_id !== companyId) ||
    backup.data.backupMetadata.some((metadata) => metadata.company_id !== companyId);

  if (hasOutOfScopeRecord) {
    throw new ApiError(400, "BACKUP_SCOPE_INVALID", "备份文件包含跨公司数据，已阻止恢复");
  }
}

function toMemberSnapshot(member: CompanyMemberRecord): BackupCompanyMemberSnapshot {
  return {
    id: member.id,
    companyId: member.companyId,
    userId: member.userId,
    phone: member.phone,
    role: member.role,
    joinedAt: member.joinedAt.toISOString()
  };
}

export class BackupsService {
  constructor(
    private readonly repository: BackupsRepository,
    private readonly companyRepository: CompanyRepository
  ) {}

  async getStatus() {
    return {
      module: "backups",
      path: "/api/backups",
      description: "完整备份、恢复预览、确认和恢复风险边界模块。",
      status: "implemented" as const,
      endpoints: [
        "GET /api/backups",
        "POST /api/backups/export",
        "POST /api/backups/preview",
        "POST /api/backups/restore"
      ]
    };
  }

  async exportBackup(
    currentUser: AuthenticatedUser,
    input: BackupExportRequestInput
  ): Promise<BackupExportResult> {
    const member = await this.requireBackupMember(input.companyId, currentUser.id);
    const company = await this.companyRepository.getCompany(input.companyId);

    if (!company) {
      throw new ApiError(404, "COMPANY_NOT_FOUND", "Company does not exist");
    }

    const members = await this.companyRepository.listActiveMembers(input.companyId);
    const createdAt = new Date().toISOString();
    const fileName = createBackupFileName(company.name, createdAt);
    const backup = localBackupFileSchema.parse({
      format: "worklog-local-backup",
      version: 1,
      createdAt,
      restoreMode: "LOCAL_REPLACE_NO_CLOUD_PUSH",
      app: {
        name: "worklog-platform",
        schemaVersion: 1
      },
      company: {
        id: company.id,
        name: company.name
      },
      members: members.map(toMemberSnapshot),
      metadata: {
        exportedByUserId: currentUser.id,
        exportedByMemberId: member.id,
        exportedByRole: member.role,
        excludesCredentials: true
      },
      data: await this.repository.readBackupData(input.companyId)
    });
    const preview = buildPreview(backup);
    const auditId = await this.repository.recordBackupExport({
      companyId: input.companyId,
      fileName,
      currentUserId: currentUser.id,
      entityCounts: {
        workers: preview.workerCount,
        workLogs: preview.workLogCount,
        syncOperations: preview.syncOperationCount,
        syncConflicts: preview.syncConflictCount,
        backupMetadata: preview.backupMetadataCount
      },
      includesPendingSync: preview.pendingSyncOperationCount > 0
    });

    return {
      fileName,
      mimeType: "application/json",
      content: JSON.stringify(backup, null, 2),
      preview,
      auditId
    };
  }

  async previewBackup(
    currentUser: AuthenticatedUser,
    input: BackupPreviewRequestInput
  ): Promise<{ preview: BackupPreview }> {
    await this.requireBackupMember(input.backup.company.id, currentUser.id);
    assertInternalCompanyScope(input.backup);

    return {
      preview: buildPreview(input.backup)
    };
  }

  async restoreBackup(
    currentUser: AuthenticatedUser,
    input: BackupRestoreRequestInput
  ): Promise<RestoreResult> {
    await this.requireBackupMember(input.companyId, currentUser.id);
    assertInternalCompanyScope(input.backup);

    if (input.backup.company.id !== input.companyId) {
      throw new ApiError(400, "BACKUP_SCOPE_INVALID", "备份所属公司与当前公司不一致");
    }

    return this.repository.restoreServerReplace({
      companyId: input.companyId,
      currentUserId: currentUser.id,
      backup: input.backup
    });
  }

  private async requireBackupMember(
    companyId: string,
    userId: string
  ): Promise<CompanyMemberRecord> {
    const member = await this.companyRepository.findActiveMember(companyId, userId);

    if (!member) {
      throw new ApiError(
        403,
        "COMPANY_ACCESS_DENIED",
        "Cannot access backups in this company"
      );
    }

    if (!canPerformFullBackupRestore(member.role)) {
      throw new ApiError(403, "PERMISSION_DENIED", "当前角色无权执行完整备份或恢复");
    }

    return member;
  }
}

export const backupsService = new BackupsService(backupsRepository, companiesRepository);
