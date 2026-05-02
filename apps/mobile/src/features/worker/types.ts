import type { SyncStatus, WorkUnit } from "@worklog/shared";

export type OwnerFilter = "ALL" | "UNASSIGNED" | string;

export type LocalWorker = {
  id: string;
  companyId: string;
  name: string;
  phone: string | null;
  ownerMemberId: string | null;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  serverVersion: number;
  syncStatus: SyncStatus;
};

export type WorkerFormValues = {
  name: string;
  phone: string;
  ownerMemberId: string | null;
  remark: string;
};

export type WorkerListFilters = {
  companyId: string;
  search?: string;
  ownerMemberId?: Exclude<OwnerFilter, "ALL">;
};

export type WorkerMutationContext = {
  companyId: string;
  currentUserId: string;
  currentMemberId: string;
  role: "MAIN_BOSS" | "DEPUTY_BOSS" | "TEAM_LEADER";
};

export type WorkerWorkLogHistoryItem = {
  id: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  syncStatus: SyncStatus;
  updatedAt: string;
};

export type WorkerWorkStats = {
  totalWorkDays: number;
  totalRecordCount: number;
  halfDayRecordCount: number;
  overtimeRecordCount: number;
  recordsWithRemarksCount: number;
  averageWorkDaysPerRecord: number;
};

export type WorkerDetail = {
  worker: LocalWorker;
  stats: WorkerWorkStats & {
    latestWorkDate: string | null;
    selectedRange: WorkerWorkStats;
  };
  historicalWorkLogs: WorkerWorkLogHistoryItem[];
};
