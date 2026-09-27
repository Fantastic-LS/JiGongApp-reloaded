import {
  canViewWorker,
  formatBusinessDate,
  formatBusinessMonth,
  getBusinessMonthRange,
  getWorkUnitLabel,
  getWorkUnitValue,
  summarizeWorkUnits,
  type MonthlySummaryQueryInput,
  type StatisticsDashboardQueryInput,
  type WorkerStatisticsQueryInput
} from "@worklog/shared";

import { ApiError } from "../_shared/apiErrors.js";
import type { AuthenticatedUser } from "../auth/service.js";
import {
  companiesRepository,
  type CompanyMemberRecord,
  type CompanyRepository
} from "../companies/repository.js";
import {
  workersRepository,
  type PublicWorkerDetail,
  type WorkerRecord,
  type WorkersRepository
} from "../workers/repository.js";
import {
  workLogsRepository,
  type WorkLogRecord,
  type WorkLogsRepository
} from "../work-logs/repository.js";

type DashboardRecentWorkLog = {
  id: string;
  workerId: string;
  workerName: string;
  workerPhone: string | null;
  workDate: string;
  workUnit: WorkLogRecord["workUnit"];
  workUnitLabel: string;
  workUnitValue: number;
  remark: string | null;
  updatedAt: string;
};

type DashboardOverview = {
  businessDate: string;
  visibleWorkerCount: number;
  todayLoggedWorkerCount: number;
  todayTotalWorkDays: number;
  todayRecordsWithRemarksCount: number;
  recentWorkLogs: DashboardRecentWorkLog[];
};

type MonthlySummaryWorkerRow = {
  workerId: string;
  workerName: string;
  workerPhone: string | null;
  ownerMemberId: string | null;
  totalWorkDays: number;
  recordCount: number;
};

type MonthlySummaryPayload = {
  month: string;
  startDate: string;
  endDate: string;
  visibleWorkerCount: number;
  workersWithRecordsCount: number;
  totalWorkDays: number;
  totalRecordCount: number;
  rows: MonthlySummaryWorkerRow[];
};

const recentWorkLogLimit = 8;

function compareRecentWorkLogs(left: WorkLogRecord, right: WorkLogRecord): number {
  const dateOrder = right.workDate.localeCompare(left.workDate);

  if (dateOrder !== 0) {
    return dateOrder;
  }

  return right.updatedAt.toISOString().localeCompare(left.updatedAt.toISOString());
}

function groupWorkLogsByWorker(
  workLogs: readonly WorkLogRecord[]
): Map<string, WorkLogRecord[]> {
  const grouped = new Map<string, WorkLogRecord[]>();

  for (const workLog of workLogs) {
    const current = grouped.get(workLog.workerId) ?? [];
    current.push(workLog);
    grouped.set(workLog.workerId, current);
  }

  return grouped;
}

export class StatisticsService {
  constructor(
    private readonly workerRepository: WorkersRepository,
    private readonly workLogRepository: WorkLogsRepository,
    private readonly companyRepository: CompanyRepository
  ) {}

  async getStatus() {
    return {
      module: "statistics",
      path: "/api/statistics",
      description: "Dashboard、工人详情统计和月度汇总查询模块。",
      status: "implemented" as const,
      endpoints: [
        "GET /api/statistics",
        "GET /api/statistics/dashboard?companyId=...&businessDate=...",
        "GET /api/statistics/monthly-summary?companyId=...&month=...",
        "GET /api/statistics/workers/:workerId?startDate=...&endDate=..."
      ]
    };
  }

  async getDashboardOverview(
    currentUser: AuthenticatedUser,
    query: StatisticsDashboardQueryInput
  ): Promise<DashboardOverview> {
    const actor = await this.requireCompanyMember(query.companyId, currentUser.id);
    const businessDate = query.businessDate ?? formatBusinessDate();
    const [workers, workLogs] = await Promise.all([
      this.workerRepository.listCompanyWorkers(query.companyId),
      this.workLogRepository.listCompanyWorkLogs({ companyId: query.companyId })
    ]);
    const visibleWorkers = workers.filter((worker) =>
      canViewWorker(actor.role, worker.ownerMemberId, actor.id)
    );
    const workerById = new Map(visibleWorkers.map((worker) => [worker.id, worker]));
    const scopedWorkLogs = workLogs.filter((workLog) => workerById.has(workLog.workerId));
    const todayWorkLogs = scopedWorkLogs.filter((workLog) => workLog.workDate === businessDate);
    const todaySummary = summarizeWorkUnits(todayWorkLogs);
    const todayLoggedWorkerIds = new Set(todayWorkLogs.map((workLog) => workLog.workerId));
    const recentWorkLogs = scopedWorkLogs
      .slice()
      .sort(compareRecentWorkLogs)
      .slice(0, recentWorkLogLimit)
      .map((workLog) => {
        const worker = workerById.get(workLog.workerId);

        if (!worker) {
          return null;
        }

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
          updatedAt: workLog.updatedAt.toISOString()
        };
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

  async getWorkerStatistics(
    currentUser: AuthenticatedUser,
    workerId: string,
    query: WorkerStatisticsQueryInput
  ): Promise<PublicWorkerDetail> {
    const worker = await this.requireWorker(workerId);
    const actor = await this.requireCompanyMember(worker.companyId, currentUser.id);

    if (!canViewWorker(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot view this worker statistics");
    }

    const range: { startDate?: string; endDate?: string } = {};

    if (query.startDate !== undefined) {
      range.startDate = query.startDate;
    }

    if (query.endDate !== undefined) {
      range.endDate = query.endDate;
    }

    return this.workerRepository.getWorkerDetail(worker, range);
  }

  async getMonthlySummary(
    currentUser: AuthenticatedUser,
    query: MonthlySummaryQueryInput
  ): Promise<MonthlySummaryPayload> {
    const actor = await this.requireCompanyMember(query.companyId, currentUser.id);
    const month = query.month ?? formatBusinessMonth();
    const range = getBusinessMonthRange(month);
    const [workers, workLogs] = await Promise.all([
      this.workerRepository.listCompanyWorkers(query.companyId),
      this.workLogRepository.listCompanyWorkLogs({
        companyId: query.companyId,
        startDate: range.startDate,
        endDate: range.endDate
      })
    ]);
    const visibleWorkers = workers.filter((worker) =>
      canViewWorker(actor.role, worker.ownerMemberId, actor.id)
    );
    const visibleWorkerIds = new Set(visibleWorkers.map((worker) => worker.id));
    const scopedWorkLogs = workLogs.filter((workLog) => visibleWorkerIds.has(workLog.workerId));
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

  private async requireCompanyMember(
    companyId: string,
    userId: string
  ): Promise<CompanyMemberRecord> {
    const member = await this.companyRepository.findActiveMember(companyId, userId);

    if (!member) {
      throw new ApiError(
        403,
        "COMPANY_ACCESS_DENIED",
        "Cannot access statistics in this company"
      );
    }

    return member;
  }

  private async requireWorker(workerId: string): Promise<WorkerRecord> {
    const worker = await this.workerRepository.findWorkerById(workerId);

    if (!worker || worker.deletedAt) {
      throw new ApiError(404, "WORKER_NOT_FOUND", "Worker does not exist or has been deleted");
    }

    return worker;
  }
}

export const statisticsService = new StatisticsService(
  workersRepository,
  workLogsRepository,
  companiesRepository
);
