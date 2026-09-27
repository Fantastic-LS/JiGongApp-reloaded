import type {
  SyncEntityTypeInput,
  SyncMutationInput,
  SyncMutationResultInput,
  SyncOperationTypeInput,
  SyncStatus,
  WorkUnit
} from "@worklog/shared";

export type LocalSyncOperation = SyncMutationInput & {
  id: string;
  status: SyncStatus;
  errorMessage: string | null;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
};

export type LocalSyncSummary = {
  lastSuccessfulSyncAt: string | null;
  lastPullCursor: string | null;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
};

export type LocalSyncConflict = {
  id: string;
  companyId: string;
  entityType: SyncEntityTypeInput;
  entityId: string;
  localPayload: Record<string, unknown>;
  serverPayload: Record<string, unknown>;
  baseServerVersion: number | null;
  serverVersion: number | null;
  reason: string;
  createdAt: string;
};

export type SyncConflictResolution = "KEEP_LOCAL" | "USE_SERVER";

export type SyncRunResult = {
  pushedCount: number;
  pulledWorkers: number;
  pulledWorkLogs: number;
  failedCount: number;
  conflictCount: number;
  lastSuccessfulSyncAt: string | null;
};

export type SyncPushResponse = {
  results: SyncMutationResultInput[];
  serverTime: string;
};

export type PulledWorker = {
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
};

export type PulledWorkLog = {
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
};

export type PulledWorkLogAuditEvent = {
  id: string;
  companyId: string;
  workLogId: string;
  batchId: string | null;
  operatorId: string;
  targetWorkerId: string;
  workDate: string;
  operationType: "CREATE" | "UPDATE" | "DELETE";
  beforeValue: {
    workDate: string;
    workUnit: WorkUnit;
    remark: string | null;
  } | null;
  afterValue: {
    workDate: string;
    workUnit: WorkUnit;
    remark: string | null;
  } | null;
  reason: string | null;
  createdAt: string;
};

export type SyncPullResponse = {
  workers: PulledWorker[];
  workLogs: PulledWorkLog[];
  workLogAuditEvents?: PulledWorkLogAuditEvent[];
  serverTime: string;
  nextCursor: string;
};

export type SyncOperationRow = {
  id: string;
  client_mutation_id: string;
  company_id: string | null;
  entity_type: SyncEntityTypeInput;
  entity_id: string;
  operation: SyncOperationTypeInput;
  payload: string;
  base_server_version: number | null;
  status: SyncStatus;
  error_message: string | null;
  attempt_count: number;
  last_attempt_at: string | null;
  created_at: string;
  updated_at: string;
};
