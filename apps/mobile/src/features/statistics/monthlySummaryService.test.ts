import { Role, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { monthlySummaryService } from "./monthlySummaryService";

const workLogServiceMock = vi.hoisted(() => ({
  listVisibleWorkers: vi.fn(),
  listWorkLogs: vi.fn()
}));

vi.mock("@/features/work-log/workLogService", () => ({
  workLogService: workLogServiceMock
}));

describe("monthlySummaryService", () => {
  beforeEach(() => {
    workLogServiceMock.listVisibleWorkers.mockReset();
    workLogServiceMock.listWorkLogs.mockReset();
  });

  it("summarizes visible workers for a month", async () => {
    workLogServiceMock.listVisibleWorkers.mockResolvedValue([
      {
        id: "worker-1",
        companyId: "company-1",
        name: "张三",
        phone: "13800138000",
        ownerMemberId: "member-1"
      },
      {
        id: "worker-2",
        companyId: "company-1",
        name: "李四",
        phone: null,
        ownerMemberId: "member-1"
      }
    ]);
    workLogServiceMock.listWorkLogs.mockResolvedValue([
      {
        id: "log-1",
        workerId: "worker-1",
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY,
        remark: null,
        updatedAt: "2026-05-01T10:00:00.000Z",
        syncStatus: "SYNCED"
      },
      {
        id: "log-2",
        workerId: "worker-1",
        workDate: "2026-05-02",
        workUnit: WorkUnit.HALF_DAY,
        remark: null,
        updatedAt: "2026-05-02T10:00:00.000Z",
        syncStatus: "SYNCED"
      }
    ]);

    const result = await monthlySummaryService.getMonthlySummary(
      {
        companyId: "company-1",
        currentUserId: "user-1",
        currentMemberId: "member-1",
        role: Role.MAIN_BOSS
      },
      "2026-05"
    );

    expect(result.month).toBe("2026-05");
    expect(result.totalWorkDays).toBe(1.5);
    expect(result.totalRecordCount).toBe(2);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]?.workerId).toBe("worker-1");
    expect(result.rows[0]?.recordCount).toBe(2);
    expect(result.rows[1]?.recordCount).toBe(0);
  });
});
