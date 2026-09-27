import type {
  LocalBackupFileInput,
  Role,
  SyncStatus,
  WorkUnit
} from "@worklog/shared";

export type BackupContext = {
  companyId: string;
  companyName: string;
  currentUserId: string;
  currentMemberId: string;
  role: Role;
};

export type BackupCompanyMemberSnapshot = {
  id: string;
  companyId: string;
  userId: string;
  phone: string;
  role: Role;
  joinedAt: string;
};

export type BackupPreview = {
  fileVersion: number;
  createdAt: string;
  companyId: string;
  companyName: string;
  workerCount: number;
  workLogCount: number;
  workLogAuditEventCount: number;
  syncOperationCount: number;
  syncConflictCount: number;
  backupMetadataCount: number;
  pendingSyncOperationCount: number;
  earliestWorkDate: string | null;
  latestWorkDate: string | null;
  restoreMode: "LOCAL_REPLACE_NO_CLOUD_PUSH";
};

export type LocalBackupExportResult = {
  fileName: string;
  mimeType: "application/json";
  content: string;
  preview: BackupPreview;
};

export type ParsedBackupResult = {
  backup: LocalBackupFileInput;
  preview: BackupPreview;
};

export type RestoreResult = {
  restoredWorkers: number;
  restoredWorkLogs: number;
  restoredWorkLogAuditEvents: number;
  restoredSyncConflicts: number;
  clearedSyncOperations: number;
  restoredBackupMetadata: number;
  restoreAuditId: string;
};

export type BackupWorkerRow = {
  id: string;
  company_id: string;
  name: string;
  phone: string | null;
  owner_member_id: string | null;
  remark: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_version: number;
  sync_status: SyncStatus;
};

export type BackupWorkLogRow = {
  id: string;
  company_id: string;
  worker_id: string;
  work_date: string;
  work_unit: WorkUnit;
  remark: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_version: number;
  sync_status: SyncStatus;
};

export type BackupWorkLogAuditEventRow = {
  id: string;
  company_id: string;
  work_log_id: string;
  batch_id: string | null;
  operator_id: string;
  target_worker_id: string;
  work_date: string;
  operation_type: "CREATE" | "UPDATE" | "DELETE";
  before_value: string | null;
  after_value: string | null;
  reason: string | null;
  created_at: string;
};

export type BackupSyncOperationRow = {
  id: string;
  client_mutation_id: string;
  company_id: string | null;
  entity_type: string;
  entity_id: string;
  operation: "CREATE" | "UPDATE" | "DELETE";
  payload: string;
  base_server_version: number | null;
  status: SyncStatus;
  error_message: string | null;
  attempt_count: number;
  last_attempt_at: string | null;
  created_at: string;
  updated_at: string;
};

export type BackupSyncConflictRow = {
  id: string;
  company_id: string | null;
  entity_type: string;
  entity_id: string;
  local_payload: string;
  server_payload: string;
  base_server_version: number | null;
  server_version: number | null;
  reason: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type BackupMetadataRow = {
  id: string;
  company_id: string | null;
  backup_version: number;
  file_name: string | null;
  created_by: string | null;
  created_at: string;
  entity_counts: string;
  includes_pending_sync: number | boolean;
  restore_status: string | null;
};
