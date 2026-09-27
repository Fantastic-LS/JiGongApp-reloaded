import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  batchCreateWorkLogsSchema,
  createWorkLogSchema,
  invitationStatusSchema,
  localBackupFileSchema,
  loginByCodeSchema,
  loginByPasswordSchema,
  roleSchema,
  syncStatusSchema,
  updateWorkLogSchema,
  verificationCodePurposeSchema,
  workLogListFilterSchema,
  workUnitSchema
} from "../schemas/index.js";

describe("shared validation schemas", () => {
  it("accepts stable enum values", () => {
    expect(roleSchema.parse("MAIN_BOSS")).toBe("MAIN_BOSS");
    expect(workUnitSchema.parse("OVERTIME_HALF_DAY")).toBe("OVERTIME_HALF_DAY");
    expect(invitationStatusSchema.parse("PENDING")).toBe("PENDING");
    expect(syncStatusSchema.parse("CONFLICT")).toBe("CONFLICT");
  });

  it("rejects unsupported enum values", () => {
    expect(() => roleSchema.parse("OWNER")).toThrow();
    expect(() => workUnitSchema.parse("HOURLY")).toThrow();
    expect(() => invitationStatusSchema.parse("DONE")).toThrow();
    expect(() => syncStatusSchema.parse("DIRTY")).toThrow();
  });

  it("validates auth request shapes", () => {
    expect(
      loginByPasswordSchema.parse({
        phone: "13800138000",
        password: "password123"
      })
    ).toEqual({
      phone: "13800138000",
      password: "password123"
    });
    expect(
      loginByCodeSchema.parse({
        phone: "13800138000",
        code: "123456"
      })
    ).toEqual({
      phone: "13800138000",
      code: "123456"
    });
    expect(verificationCodePurposeSchema.parse("RESET_PASSWORD")).toBe(
      "RESET_PASSWORD"
    );
    expect(() =>
      changePasswordSchema.parse({
        currentPassword: "short",
        newPassword: "password123"
      })
    ).toThrow();
  });

  it("validates work log request shapes", () => {
    expect(
      createWorkLogSchema.parse({
        companyId: "company-1",
        workerId: "worker-1",
        workDate: "2026-05-01",
        workUnit: "FULL_DAY",
        remark: "  historical entry  ",
        correctionReason: "  核对纸面考勤  "
      })
    ).toEqual({
      companyId: "company-1",
      workerId: "worker-1",
      workDate: "2026-05-01",
      workUnit: "FULL_DAY",
      remark: "historical entry",
      correctionReason: "核对纸面考勤"
    });
    expect(() =>
      createWorkLogSchema.parse({
        companyId: "company-1",
        workerId: "worker-1",
        workDate: "2026-05-01",
        workUnit: "FULL_DAY",
        remark: "historical entry"
      })
    ).toThrow(/历史日期补记必须填写原因/);
    for (const correctionReason of ["   ", "短"]) {
      expect(() =>
        createWorkLogSchema.parse({
          companyId: "company-1",
          workerId: "worker-1",
          workDate: "2026-05-01",
          workUnit: "FULL_DAY",
          correctionReason
        })
      ).toThrow();
    }
    expect(() =>
      batchCreateWorkLogsSchema.parse({
        companyId: "company-1",
        workerIds: ["worker-1"],
        workDates: ["2026-05-01"],
        workUnit: "FULL_DAY",
        remark: "normal remark",
        correctionReason: "   "
      })
    ).toThrow();
    expect(
      updateWorkLogSchema.parse({
        remark: ""
      })
    ).toEqual({ remark: null });
    expect(
      workLogListFilterSchema.parse({
        companyId: "company-1",
        workerId: "worker-1",
        startDate: "2026-05-01",
        endDate: "2026-05-31"
      })
    ).toEqual({
      companyId: "company-1",
      workerId: "worker-1",
      startDate: "2026-05-01",
      endDate: "2026-05-31"
    });
    expect(() =>
      createWorkLogSchema.parse({
        companyId: "company-1",
        workerId: "worker-1",
        workDate: "2026/05/01",
        workUnit: "FULL_DAY"
      })
    ).toThrow();
  });

  it("validates local backup file shape", () => {
    const backup = {
      format: "worklog-local-backup",
      version: 1,
      createdAt: "2026-05-01T00:00:00.000Z",
      restoreMode: "LOCAL_REPLACE_NO_CLOUD_PUSH",
      app: {
        name: "worklog-platform",
        schemaVersion: 1
      },
      company: {
        id: "company-1",
        name: "施工队"
      },
      members: [
        {
          id: "member-1",
          companyId: "company-1",
          userId: "user-1",
          phone: "13800138000",
          role: "MAIN_BOSS",
          joinedAt: "2026-05-01T00:00:00.000Z"
        }
      ],
      metadata: {
        exportedByUserId: "user-1",
        exportedByMemberId: "member-1",
        exportedByRole: "MAIN_BOSS",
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
            created_by: "user-1",
            updated_by: "user-1",
            created_at: "2026-05-01T00:00:00.000Z",
            updated_at: "2026-05-01T00:00:00.000Z",
            deleted_at: null,
            server_version: 0,
            sync_status: "PENDING"
          }
        ],
        workLogs: [
          {
            id: "worklog-1",
            company_id: "company-1",
            worker_id: "worker-1",
            work_date: "2026-05-01",
            work_unit: "FULL_DAY",
            remark: "补工",
            created_by: "user-1",
            updated_by: "user-1",
            created_at: "2026-05-01T00:00:00.000Z",
            updated_at: "2026-05-01T00:00:00.000Z",
            deleted_at: null,
            server_version: 0,
            sync_status: "PENDING"
          }
        ],
        syncOperations: [],
        syncConflicts: [],
        backupMetadata: []
      }
    };

    expect(localBackupFileSchema.parse(backup).version).toBe(1);
    expect(() =>
      localBackupFileSchema.parse({
        ...backup,
        restoreMode: "OVERWRITE_CLOUD"
      })
    ).toThrow();
  });
});
