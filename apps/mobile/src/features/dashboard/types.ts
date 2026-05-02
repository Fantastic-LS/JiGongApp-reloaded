import type { SyncStatus, WorkUnit } from "@worklog/shared";

export type DashboardRecentWorkLog = {
  id: string;
  workerId: string;
  workerName: string;
  workerPhone: string | null;
  workDate: string;
  workUnit: WorkUnit;
  workUnitLabel: string;
  workUnitValue: number;
  remark: string | null;
  updatedAt: string;
  syncStatus: SyncStatus;
};

export type DashboardOverview = {
  businessDate: string;
  visibleWorkerCount: number;
  todayLoggedWorkerCount: number;
  todayTotalWorkDays: number;
  todayRecordsWithRemarksCount: number;
  recentWorkLogs: DashboardRecentWorkLog[];
};
