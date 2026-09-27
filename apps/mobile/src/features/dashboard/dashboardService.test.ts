import { Role, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { dashboardService } from "./dashboardService";

const workLogServiceMock = vi.hoisted(() => ({
  listVisibleWorkers: vi.fn(),
  listWorkLogs: vi.fn()
}));

vi.mock("@/features/work-log/workLogService", () => ({
  workLogService: workLogServiceMock
}));

describe("dashboardService", () => {
  beforeEach(() => {
    workLogServiceMock.listVisibleWorkers.mockReset();
    workLogServiceMock.listWorkLogs.mockReset();
  });

  it("computes today counts and recent work logs in visible scope", async () => {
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
        remark: "今日备注",
        updatedAt: "2026-05-01T10:00:00.000Z",
        syncStatus: "PENDING"
      },
      {
        id: "log-2",
        workerId: "worker-2",
        workDate: "2026-05-01",
        workUnit: WorkUnit.OVERTIME_HALF_DAY,
        remark: null,
        updatedAt: "2026-05-01T11:00:00.000Z",
        syncStatus: "SYNCED"
      },
      {
        id: "log-3",
        workerId: "worker-1",
        workDate: "2026-04-30",
        workUnit: WorkUnit.HALF_DAY,
        remark: null,
        updatedAt: "2026-04-30T09:00:00.000Z",
        syncStatus: "FAILED"
      }
    ]);

    const result = await dashboardService.getOverview(
      {
        companyId: "company-1",
        currentUserId: "user-1",
        currentMemberId: "member-1",
        role: Role.TEAM_LEADER
      },
      "2026-05-01"
    );

    expect(result.visibleWorkerCount).toBe(2);
    expect(result.todayLoggedWorkerCount).toBe(2);
    expect(result.todayTotalWorkDays).toBe(1.5);
    expect(result.todayRecordsWithRemarksCount).toBe(1);
    expect(result.recentWorkLogs[0]?.id).toBe("log-2");
    expect(result.recentWorkLogs[0]?.workUnitLabel).toBe("加班半天");
  });
});
