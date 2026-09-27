import { Role, SyncStatus, type LocalBackupFileInput } from "@worklog/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { backupService } from "./backupService";

const localBackupRepositoryMock = vi.hoisted(() => ({
  readBackupData: vi.fn(),
  recordBackupExport: vi.fn(),
  restoreLocalReplace: vi.fn()
}));

vi.mock("./localBackupRepository", () => ({
  localBackupRepository: localBackupRepositoryMock
}));

function createBackup(): LocalBackupFileInput {
  return {
    format: "worklog-local-backup",
    version: 1,
    createdAt: "2026-05-01T10:00:00.000Z",
    restoreMode: "LOCAL_REPLACE_NO_CLOUD_PUSH",
    app: {
      name: "worklog-platform",
      schemaVersion: 1
    },
    company: {
      id: "company-1",
      name: "施工队"
    },
    members: [],
    metadata: {
      exportedByUserId: "user-main",
      exportedByMemberId: "member-main",
      exportedByRole: Role.MAIN_BOSS,
      excludesCredentials: true
    },
    data: {
      workers: [
        {
          id: "worker-1",
          company_id: "company-1",
          name: "张三",
          phone: null,
          owner_member_id: null,
          remark: null,
          created_by: "user-main",
          updated_by: "user-main",
          created_at: "2026-05-01T10:00:00.000Z",
          updated_at: "2026-05-01T10:00:00.000Z",
          deleted_at: null,
          server_version: 0,
          sync_status: SyncStatus.SYNCED
        }
      ],
      workLogs: [
        {
          id: "log-1",
          company_id: "company-1",
          worker_id: "worker-1",
          work_date: "2026-05-01",
          work_unit: "FULL_DAY",
          remark: null,
          created_by: "user-main",
          updated_by: "user-main",
          created_at: "2026-05-01T10:00:00.000Z",
          updated_at: "2026-05-01T10:00:00.000Z",
          deleted_at: null,
          server_version: 0,
          sync_status: SyncStatus.SYNCED
        }
      ],
      workLogAuditEvents: [],
      syncOperations: [],
      syncConflicts: [],
      backupMetadata: []
    }
  };
}

describe("backupService", () => {
  beforeEach(() => {
    localBackupRepositoryMock.readBackupData.mockReset();
    localBackupRepositoryMock.recordBackupExport.mockReset();
    localBackupRepositoryMock.restoreLocalReplace.mockReset();
  });

  it("exports previewable backup content for MAIN_BOSS", async () => {
    const backup = createBackup();
    localBackupRepositoryMock.readBackupData.mockResolvedValue(backup.data);
    localBackupRepositoryMock.recordBackupExport.mockResolvedValue("backup-audit-1");

    const result = await backupService.exportLocalBackup(
      {
        companyId: "company-1",
        companyName: "施工队",
        currentUserId: "user-main",
        currentMemberId: "member-main",
        role: Role.MAIN_BOSS
      },
      []
    );

    expect(result.preview.workerCount).toBe(1);
    expect(result.preview.workLogCount).toBe(1);
    expect(result.fileName).toContain("worklog-backup");
    expect(result.content).toContain("worklog-local-backup");
  });

  it("rejects restore for non MAIN_BOSS", async () => {
    await expect(
      backupService.restoreLocalBackup(
        {
          companyId: "company-1",
          companyName: "施工队",
          currentUserId: "user-leader",
          currentMemberId: "member-leader",
          role: Role.TEAM_LEADER
        },
        createBackup()
      )
    ).rejects.toThrow("当前角色无权执行完整备份或恢复");
  });
});
