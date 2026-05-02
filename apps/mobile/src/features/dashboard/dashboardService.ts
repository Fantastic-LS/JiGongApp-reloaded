import {
  formatBusinessDate,
  getWorkUnitLabel,
  getWorkUnitValue,
  summarizeWorkUnits
} from "@worklog/shared";

import type { LocalWorker, WorkerMutationContext } from "@/features/worker/types";
import type { LocalWorkLog } from "@/features/work-log/types";
import { workLogService } from "@/features/work-log/workLogService";

import type { DashboardOverview, DashboardRecentWorkLog } from "./types";

const recentWorkLogLimit = 8;

function compareRecentWorkLogs(left: LocalWorkLog, right: LocalWorkLog): number {
  const dateOrder = right.workDate.localeCompare(left.workDate);

  if (dateOrder !== 0) {
    return dateOrder;
  }

  return right.updatedAt.localeCompare(left.updatedAt);
}

function toRecentWorkLog(
  workLog: LocalWorkLog,
  worker: LocalWorker
): DashboardRecentWorkLog {
  return {
    id: workLog.id,
    workerId: workLog.workerId,
    workerName: worker.name,
    workerPhone: worker.phone,
    workDate: workLog.workDate,
    workUnit: workLog.workUnit,
    workUnitLabel: getWorkUnitLabel(workLog.workUnit),
    workUnitValue: getWorkUnitValue(workLog.workUnit),
    remark: workLog.remark,
    updatedAt: workLog.updatedAt,
    syncStatus: workLog.syncStatus
  };
}

export const dashboardService = {
  async getOverview(
    context: WorkerMutationContext,
    businessDate = formatBusinessDate()
  ): Promise<DashboardOverview> {
    const [visibleWorkers, visibleWorkLogs] = await Promise.all([
      workLogService.listVisibleWorkers(context),
      workLogService.listWorkLogs(context, {})
    ]);
    const workerById = new Map(visibleWorkers.map((worker) => [worker.id, worker]));
    const scopedWorkLogs = visibleWorkLogs.filter((workLog) =>
      workerById.has(workLog.workerId)
    );
    const todayWorkLogs = scopedWorkLogs.filter(
      (workLog) => workLog.workDate === businessDate
    );
    const todaySummary = summarizeWorkUnits(todayWorkLogs);
    const todayLoggedWorkerIds = new Set(
      todayWorkLogs.map((workLog) => workLog.workerId)
    );
    const recentWorkLogs = scopedWorkLogs
      .slice()
      .sort(compareRecentWorkLogs)
      .slice(0, recentWorkLogLimit)
      .map((workLog) => {
        const worker = workerById.get(workLog.workerId);

        if (!worker) {
          return null;
        }

        return toRecentWorkLog(workLog, worker);
      })
      .filter((workLog): workLog is DashboardRecentWorkLog => workLog !== null);

    return {
      businessDate,
      visibleWorkerCount: visibleWorkers.length,
      todayLoggedWorkerCount: todayLoggedWorkerIds.size,
      todayTotalWorkDays: todaySummary.totalValue,
      todayRecordsWithRemarksCount: todayWorkLogs.filter((workLog) =>
        Boolean(workLog.remark?.trim())
      ).length,
      recentWorkLogs
    };
  }
};
