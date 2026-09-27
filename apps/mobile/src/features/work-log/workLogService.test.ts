import { Role, SyncStatus, WorkUnit } from "@worklog/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LocalWorker } from "@/features/worker/types";

import type { LocalWorkLog } from "./types";
import { workLogService } from "./workLogService";

const { workerRepositoryMock, workLogRepositoryMock } = vi.hoisted(() => ({
  workerRepositoryMock: {
    getWorkerById: vi.fn(),
    listWorkers: vi.fn()
  },
  workLogRepositoryMock: {
    createWorkLog: vi.fn(),
    findActiveByWorkerDate: vi.fn(),
    listWorkLogs: vi.fn(),
    getWorkLogById: vi.fn(),
    updateWorkLog: vi.fn(),
    softDeleteWorkLog: vi.fn(),
    listAuditEvents: vi.fn()
  }
}));

vi.mock("@/features/worker/localWorkerRepository", () => ({
  localWorkerRepository: workerRepositoryMock
}));

vi.mock("./localWorkLogRepository", () => ({
  localWorkLogRepository: workLogRepositoryMock
}));

const context = {
  companyId: "company-1",
  currentUserId: "user-1",
  currentMemberId: "member-1",
  role: Role.MAIN_BOSS
};

function worker(id: string, name: string): LocalWorker {
  return {
    id,
    companyId: "company-1",
    name,
    phone: null,
    ownerMemberId: null,
    remark: null,
    createdBy: "user-1",
    updatedBy: "user-1",
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    deletedAt: null,
    serverVersion: 0,
    syncStatus: SyncStatus.PENDING
  };
}

function workLog(input: {
  id: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
}): LocalWorkLog {
  return {
    id: input.id,
    companyId: "company-1",
    workerId: input.workerId,
    workDate: input.workDate,
    workUnit: input.workUnit,
    remark: null,
    createdBy: "user-1",
    updatedBy: "user-1",
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    deletedAt: null,
    serverVersion: 0,
    syncStatus: SyncStatus.PENDING
  };
}

describe("workLogService batch entry", () => {
  beforeEach(() => {
    workerRepositoryMock.getWorkerById.mockReset();
    workerRepositoryMock.listWorkers.mockReset();
    workLogRepositoryMock.createWorkLog.mockReset();
    workLogRepositoryMock.findActiveByWorkerDate.mockReset();
    workLogRepositoryMock.listWorkLogs.mockReset();
    workLogRepositoryMock.getWorkLogById.mockReset();
    workLogRepositoryMock.updateWorkLog.mockReset();
    workLogRepositoryMock.softDeleteWorkLog.mockReset();
    workLogRepositoryMock.listAuditEvents.mockReset();
  });

  it("supports one worker across multiple dates and multiple workers in one operation", async () => {
    const workers = [worker("worker-1", "张三"), worker("worker-2", "李四")];
    workerRepositoryMock.getWorkerById.mockImplementation(async (id: string) =>
      workers.find((item) => item.id === id) ?? null
    );
    workLogRepositoryMock.findActiveByWorkerDate.mockImplementation(
      async (workerId: string, workDate: string) =>
        workerId === "worker-1" && workDate === "2026-08-01"
          ? workLog({
              id: "existing-1",
              workerId,
              workDate,
              workUnit: WorkUnit.HALF_DAY
            })
          : null
    );
    workLogRepositoryMock.createWorkLog.mockImplementation(
      async (input: { workerId: string; workDate: string; workUnit: WorkUnit }) =>
        workLog({
          id: input.workerId + "-" + input.workDate,
          workerId: input.workerId,
          workDate: input.workDate,
          workUnit: input.workUnit
        })
    );
    const progress: Array<[number, number]> = [];

    const result = await workLogService.batchCreateWorkLogs(
      context,
      {
        workerIds: ["worker-1", "worker-2"],
        workDates: ["2026-08-01", "2026-08-02"],
        workUnit: WorkUnit.FULL_DAY,
        remark: "班组施工",
        correctionReason: "根据考勤记录批量补录"
      },
      (completed, total) => progress.push([completed, total])
    );

    expect(result.created).toHaveLength(3);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]).toMatchObject({
      workerName: "张三",
      workDate: "2026-08-01",
      reason: "该工人该日期已有记录，未覆盖"
    });
    expect(result.failed).toHaveLength(0);
    expect(workLogRepositoryMock.createWorkLog).toHaveBeenCalledTimes(3);
    expect(workLogRepositoryMock.createWorkLog).toHaveBeenCalledWith(
      expect.objectContaining({
        correctionReason: "根据考勤记录批量补录",
        batchId: expect.any(String)
      })
    );
    expect(progress.at(-1)).toEqual([4, 4]);
  });

  it("rejects a batch without a meaningful correction reason before writing", async () => {
    await expect(
      workLogService.batchCreateWorkLogs(context, {
        workerIds: ["worker-1"],
        workDates: ["2026-08-01"],
        workUnit: WorkUnit.FULL_DAY,
        remark: "普通备注不能代替原因",
        correctionReason: "   "
      })
    ).rejects.toThrow("补记原因至少填写 5 个有效字符");
    expect(workLogRepositoryMock.createWorkLog).not.toHaveBeenCalled();
  });

  it("does not accept the ordinary remark as a historical correction reason", async () => {
    await expect(
      workLogService.createWorkLog(context, {
        workerId: "worker-1",
        workDate: "2026-08-01",
        workUnit: WorkUnit.FULL_DAY,
        remark: "这不是补记原因"
      })
    ).rejects.toThrow("历史日期补记必须填写至少 5 个有效字符的原因");
    expect(workerRepositoryMock.getWorkerById).not.toHaveBeenCalled();
  });
});
