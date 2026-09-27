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
  correctionReason?: string;
};

export type BatchWorkLogFormValues = {
  workerIds: string[];
  workDates: string[];
  workUnit: WorkUnit;
  remark: string;
  correctionReason: string;
};

export type BatchWorkLogSkippedItem = {
  workerId: string;
  workerName: string;
  existingWorkLogId: string;
  workDate: string;
  reason: string;
};

export type BatchWorkLogFailedItem = {
  workerId: string;
  workerName: string;
  workDate: string;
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

export type LocalWorkLogAuditValue = {
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
};

export type LocalWorkLogAuditEvent = {
  id: string;
  companyId: string;
  workLogId: string;
  batchId: string | null;
  operatorId: string;
  targetWorkerId: string;
  workDate: string;
  operationType: "CREATE" | "UPDATE" | "DELETE";
  beforeValue: LocalWorkLogAuditValue | null;
  afterValue: LocalWorkLogAuditValue | null;
  reason: string | null;
  createdAt: string;
};

export type LocalWorkLogAuditListItem = LocalWorkLogAuditEvent & {
  targetWorkerName: string;
};
