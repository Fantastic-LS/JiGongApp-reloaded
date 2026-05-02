import {
  formatBusinessMonth,
  getBusinessMonthRange,
  summarizeWorkUnits
} from "@worklog/shared";

import type { WorkerMutationContext } from "@/features/worker/types";
import type { LocalWorkLog } from "@/features/work-log/types";
import { workLogService } from "@/features/work-log/workLogService";

import type { MonthlySummary, MonthlySummaryWorkerRow } from "./types";

function groupWorkLogsByWorker(
  workLogs: readonly LocalWorkLog[]
): Map<string, LocalWorkLog[]> {
  const grouped = new Map<string, LocalWorkLog[]>();

  for (const workLog of workLogs) {
    const current = grouped.get(workLog.workerId) ?? [];
    current.push(workLog);
    grouped.set(workLog.workerId, current);
  }

  return grouped;
}

export const monthlySummaryService = {
  async getMonthlySummary(
    context: WorkerMutationContext,
    month = formatBusinessMonth()
  ): Promise<MonthlySummary> {
    const range = getBusinessMonthRange(month);
    const [visibleWorkers, visibleWorkLogs] = await Promise.all([
      workLogService.listVisibleWorkers(context),
      workLogService.listWorkLogs(context, {
        startDate: range.startDate,
        endDate: range.endDate
      })
    ]);
    const workerById = new Map(visibleWorkers.map((worker) => [worker.id, worker]));
    const scopedWorkLogs = visibleWorkLogs.filter((workLog) =>
      workerById.has(workLog.workerId)
    );
    const logsByWorker = groupWorkLogsByWorker(scopedWorkLogs);
    const rows: MonthlySummaryWorkerRow[] = visibleWorkers.map((worker) => {
      const workerLogs = logsByWorker.get(worker.id) ?? [];
      const summary = summarizeWorkUnits(workerLogs);

      return {
        workerId: worker.id,
        workerName: worker.name,
        workerPhone: worker.phone,
        ownerMemberId: worker.ownerMemberId,
        totalWorkDays: summary.totalValue,
        recordCount: summary.totalEntries
      };
    });
    const totalSummary = summarizeWorkUnits(scopedWorkLogs);

    return {
      month: range.month,
      startDate: range.startDate,
      endDate: range.endDate,
      visibleWorkerCount: rows.length,
      workersWithRecordsCount: rows.filter((row) => row.recordCount > 0).length,
      totalWorkDays: totalSummary.totalValue,
      totalRecordCount: totalSummary.totalEntries,
      rows
    };
  }
};
