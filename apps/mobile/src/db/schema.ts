import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import {
  INVITATION_STATUSES,
  ROLES,
  SYNC_STATUSES,
  WORK_UNITS,
  type BusinessDateInput,
  type InvitationStatus,
  type Role,
  type SyncStatus,
  type WorkUnit
} from "@worklog/shared";

type JsonRecord = Record<string, unknown>;
type IsoDateTimeString = string;

export const syncEntityTypes = [
  "users",
  "companies",
  "company_members",
  "invitations",
  "workers",
  "work_logs",
  "backup_metadata"
] as const;

export const syncOperationTypes = ["CREATE", "UPDATE", "DELETE"] as const;

export type SyncEntityType = (typeof syncEntityTypes)[number];
export type SyncOperationType = (typeof syncOperationTypes)[number];

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    phone: text("phone").notNull(),
    displayName: text("display_name"),
    passwordChangedAt: text("password_changed_at").$type<IsoDateTimeString | null>(),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull(),
    deletedAt: text("deleted_at").$type<IsoDateTimeString | null>(),
    serverVersion: integer("server_version").notNull().default(0),
    syncStatus: text("sync_status", { enum: SYNC_STATUSES })
      .$type<SyncStatus>()
      .notNull()
  },
  (table) => ({
    phoneIdx: uniqueIndex("users_phone_idx").on(table.phone)
  })
);

export const authSessions = sqliteTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    secureTokenKey: text("secure_token_key"),
    sessionVersion: integer("session_version").notNull().default(0),
    expiresAt: text("expires_at").$type<IsoDateTimeString | null>(),
    revokedAt: text("revoked_at").$type<IsoDateTimeString | null>(),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull()
  },
  (table) => ({
    userIdIdx: index("auth_sessions_user_id_idx").on(table.userId)
  })
);

export const companies = sqliteTable(
  "companies",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    ownerUserId: text("owner_user_id").references(() => users.id),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull(),
    deletedAt: text("deleted_at").$type<IsoDateTimeString | null>(),
    serverVersion: integer("server_version").notNull().default(0),
    syncStatus: text("sync_status", { enum: SYNC_STATUSES })
      .$type<SyncStatus>()
      .notNull()
  },
  (table) => ({
    ownerUserIdIdx: index("companies_owner_user_id_idx").on(table.ownerUserId)
  })
);

export const companyMembers = sqliteTable(
  "company_members",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    role: text("role", { enum: ROLES }).$type<Role>().notNull(),
    joinedAt: text("joined_at").$type<IsoDateTimeString>().notNull(),
    removedAt: text("removed_at").$type<IsoDateTimeString | null>(),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull(),
    deletedAt: text("deleted_at").$type<IsoDateTimeString | null>(),
    serverVersion: integer("server_version").notNull().default(0),
    syncStatus: text("sync_status", { enum: SYNC_STATUSES })
      .$type<SyncStatus>()
      .notNull()
  },
  (table) => ({
    companyUserIdx: uniqueIndex("company_members_company_user_idx").on(
      table.companyId,
      table.userId
    ),
    roleIdx: index("company_members_role_idx").on(table.companyId, table.role)
  })
);

export const invitations = sqliteTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    phone: text("phone").notNull(),
    role: text("role", { enum: ROLES }).$type<Role>().notNull(),
    status: text("status", { enum: INVITATION_STATUSES })
      .$type<InvitationStatus>()
      .notNull(),
    invitedByUserId: text("invited_by_user_id")
      .notNull()
      .references(() => users.id),
    expiresAt: text("expires_at").$type<IsoDateTimeString>().notNull(),
    acceptedAt: text("accepted_at").$type<IsoDateTimeString | null>(),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull(),
    deletedAt: text("deleted_at").$type<IsoDateTimeString | null>(),
    serverVersion: integer("server_version").notNull().default(0),
    syncStatus: text("sync_status", { enum: SYNC_STATUSES })
      .$type<SyncStatus>()
      .notNull()
  },
  (table) => ({
    companyPhoneIdx: index("invitations_company_phone_idx").on(
      table.companyId,
      table.phone
    ),
    statusIdx: index("invitations_status_idx").on(table.status)
  })
);

export const workers = sqliteTable(
  "workers",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    name: text("name").notNull(),
    phone: text("phone"),
    ownerMemberId: text("owner_member_id").references(() => companyMembers.id),
    remark: text("remark"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    updatedBy: text("updated_by")
      .notNull()
      .references(() => users.id),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull(),
    deletedAt: text("deleted_at").$type<IsoDateTimeString | null>(),
    serverVersion: integer("server_version").notNull().default(0),
    syncStatus: text("sync_status", { enum: SYNC_STATUSES })
      .$type<SyncStatus>()
      .notNull()
  },
  (table) => ({
    companyIdx: index("workers_company_idx").on(table.companyId),
    ownerMemberIdx: index("workers_owner_member_idx").on(table.ownerMemberId),
    updatedAtIdx: index("workers_updated_at_idx").on(table.updatedAt)
  })
);

export const workLogs = sqliteTable(
  "work_logs",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    workerId: text("worker_id")
      .notNull()
      .references(() => workers.id),
    workDate: text("work_date").$type<BusinessDateInput>().notNull(),
    workUnit: text("work_unit", { enum: WORK_UNITS }).$type<WorkUnit>().notNull(),
    remark: text("remark"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    updatedBy: text("updated_by")
      .notNull()
      .references(() => users.id),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull(),
    deletedAt: text("deleted_at").$type<IsoDateTimeString | null>(),
    serverVersion: integer("server_version").notNull().default(0),
    syncStatus: text("sync_status", { enum: SYNC_STATUSES })
      .$type<SyncStatus>()
      .notNull()
  },
  (table) => ({
    companyDateIdx: index("work_logs_company_date_idx").on(
      table.companyId,
      table.workDate
    ),
    workerDateIdx: index("work_logs_worker_date_idx").on(
      table.workerId,
      table.workDate
    ),
    syncStatusIdx: index("work_logs_sync_status_idx").on(table.syncStatus),
    activeWorkerDateIdx: uniqueIndex("work_logs_worker_date_active_idx")
      .on(table.workerId, table.workDate)
      .where(sql`deleted_at IS NULL`)
  })
);

export const workLogAuditEvents = sqliteTable(
  "work_log_audit_events",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id").notNull(),
    workLogId: text("work_log_id").notNull(),
    batchId: text("batch_id"),
    operatorId: text("operator_id").notNull(),
    targetWorkerId: text("target_worker_id").notNull(),
    workDate: text("work_date").$type<BusinessDateInput>().notNull(),
    operationType: text("operation_type", { enum: ["CREATE", "UPDATE", "DELETE"] })
      .$type<"CREATE" | "UPDATE" | "DELETE">()
      .notNull(),
    beforeValue: text("before_value", { mode: "json" }).$type<JsonRecord | null>(),
    afterValue: text("after_value", { mode: "json" }).$type<JsonRecord | null>(),
    reason: text("reason"),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull()
  },
  (table) => ({
    companyDateIdx: index("work_log_audit_company_date_idx").on(
      table.companyId,
      table.workDate
    ),
    workerDateIdx: index("work_log_audit_worker_date_idx").on(
      table.targetWorkerId,
      table.workDate
    ),
    batchIdx: index("work_log_audit_batch_idx").on(table.batchId)
  })
);

export const syncOperations = sqliteTable(
  "sync_operations",
  {
    id: text("id").primaryKey(),
    clientMutationId: text("client_mutation_id").notNull(),
    companyId: text("company_id").references(() => companies.id),
    entityType: text("entity_type", { enum: syncEntityTypes })
      .$type<SyncEntityType>()
      .notNull(),
    entityId: text("entity_id").notNull(),
    operation: text("operation", { enum: syncOperationTypes })
      .$type<SyncOperationType>()
      .notNull(),
    payload: text("payload", { mode: "json" }).$type<JsonRecord>().notNull(),
    baseServerVersion: integer("base_server_version"),
    status: text("status", { enum: SYNC_STATUSES }).$type<SyncStatus>().notNull(),
    errorMessage: text("error_message"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastAttemptAt: text("last_attempt_at").$type<IsoDateTimeString | null>(),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull()
  },
  (table) => ({
    clientMutationIdx: uniqueIndex("sync_operations_client_mutation_idx").on(
      table.clientMutationId
    ),
    statusCreatedAtIdx: index("sync_operations_status_created_at_idx").on(
      table.status,
      table.createdAt
    ),
    entityIdx: index("sync_operations_entity_idx").on(table.entityType, table.entityId)
  })
);

export const syncConflicts = sqliteTable(
  "sync_conflicts",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id").references(() => companies.id),
    entityType: text("entity_type", { enum: syncEntityTypes })
      .$type<SyncEntityType>()
      .notNull(),
    entityId: text("entity_id").notNull(),
    localPayload: text("local_payload", { mode: "json" }).$type<JsonRecord>().notNull(),
    serverPayload: text("server_payload", { mode: "json" }).$type<JsonRecord>().notNull(),
    baseServerVersion: integer("base_server_version"),
    serverVersion: integer("server_version"),
    reason: text("reason").notNull(),
    resolvedAt: text("resolved_at").$type<IsoDateTimeString | null>(),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull()
  },
  (table) => ({
    unresolvedIdx: index("sync_conflicts_unresolved_idx").on(table.resolvedAt),
    entityIdx: index("sync_conflicts_entity_idx").on(table.entityType, table.entityId)
  })
);

export const backupMetadata = sqliteTable(
  "backup_metadata",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id").references(() => companies.id),
    backupVersion: integer("backup_version").notNull(),
    fileName: text("file_name"),
    createdBy: text("created_by").references(() => users.id),
    createdAt: text("created_at").$type<IsoDateTimeString>().notNull(),
    entityCounts: text("entity_counts", { mode: "json" }).$type<JsonRecord>().notNull(),
    includesPendingSync: integer("includes_pending_sync", { mode: "boolean" })
      .notNull()
      .default(false),
    restoreStatus: text("restore_status")
  },
  (table) => ({
    companyCreatedAtIdx: index("backup_metadata_company_created_at_idx").on(
      table.companyId,
      table.createdAt
    )
  })
);

export const syncMetadata = sqliteTable("sync_metadata", {
  companyId: text("company_id").primaryKey(),
  lastPullCursor: text("last_pull_cursor").$type<IsoDateTimeString | null>(),
  lastSuccessfulSyncAt: text("last_successful_sync_at").$type<IsoDateTimeString | null>(),
  updatedAt: text("updated_at").$type<IsoDateTimeString>().notNull()
});
