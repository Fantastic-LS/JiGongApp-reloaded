import type { SyncStatus, WorkUnit } from "@worklog/shared";

export type LocalWorkLog = {
  id: string;
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  serverVersion: number;
  syncStatus: SyncStatus;
};

export type WorkLogFormValues = {
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string;
};

export type BatchWorkLogFormValues = {
  workerIds: string[];
  workDate: string;
  workUnit: WorkUnit;
  remark: string;
};

export type BatchWorkLogSkippedItem = {
  workerId: string;
  workerName: string;
  existingWorkLogId: string;
  workDate: string;
};

export type BatchWorkLogFailedItem = {
  workerId: string;
  workerName: string;
  reason: string;
};

export type BatchWorkLogResult = {
  created: LocalWorkLog[];
  skipped: BatchWorkLogSkippedItem[];
  failed: BatchWorkLogFailedItem[];
};

export type WorkLogListFilters = {
  companyId: string;
  workerId?: string;
  startDate?: string;
  endDate?: string;
};
