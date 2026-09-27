import { Role, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { exportService } from "./exportService";

const workLogServiceMock = vi.hoisted(() => ({
  listVisibleWorkers: vi.fn(),
  listWorkLogs: vi.fn()
}));

vi.mock("@/features/work-log/workLogService", () => ({
  workLogService: workLogServiceMock
}));

describe("exportService", () => {
  beforeEach(() => {
    workLogServiceMock.listVisibleWorkers.mockReset();
    workLogServiceMock.listWorkLogs.mockReset();
  });

  it("exports CSV rows for MAIN_BOSS", async () => {
    workLogServiceMock.listVisibleWorkers.mockResolvedValue([
      {
        id: "worker-1",
        companyId: "company-1",
        name: "张三",
        phone: "13800138000",
        ownerMemberId: "member-leader"
      }
    ]);
    workLogServiceMock.listWorkLogs.mockResolvedValue([
      {
        id: "log-1",
        workerId: "worker-1",
        workDate: "2026-05-01",
        workUnit: WorkUnit.FULL_DAY,
        remark: "导出备注",
        createdBy: "user-main",
        updatedAt: "2026-05-01T10:00:00.000Z",
        createdAt: "2026-05-01T09:00:00.000Z"
      }
    ]);

    const result = await exportService.exportWorkLogs(
      {
        companyId: "company-1",
        currentUserId: "user-main",
        currentMemberId: "member-main",
        role: Role.MAIN_BOSS
      },
      [
        {
          id: "member-main",
          companyId: "company-1",
          userId: "user-main",
          phone: "13900139000",
          role: Role.MAIN_BOSS,
          joinedAt: "2026-05-01T00:00:00.000Z"
        },
        {
          id: "member-leader",
          companyId: "company-1",
          userId: "user-leader",
          phone: "13700137000",
          role: Role.TEAM_LEADER,
          joinedAt: "2026-05-01T00:00:00.000Z"
        }
      ],
      {
        scope: "ALL_WORKERS",
        startDate: "2026-05-01",
        endDate: "2026-05-31"
      }
    );

    expect(result.rowCount).toBe(1);
    expect(result.fileName).toContain("all_workers");
    expect(result.content).toContain("张三");
    expect(result.rows[0]?.ownerTeamLeader).toContain("13700137000");
  });

  it("rejects all-worker export for TEAM_LEADER", async () => {
    workLogServiceMock.listVisibleWorkers.mockResolvedValue([]);
    workLogServiceMock.listWorkLogs.mockResolvedValue([]);

    await expect(
      exportService.exportWorkLogs(
        {
          companyId: "company-1",
          currentUserId: "user-leader",
          currentMemberId: "member-leader",
          role: Role.TEAM_LEADER
        },
        [],
        {
          scope: "ALL_WORKERS"
        }
      )
    ).rejects.toThrow("当前角色不能导出全部工人数据");
  });
});
