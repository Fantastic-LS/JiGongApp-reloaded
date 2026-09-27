import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import {
  INVITATION_STATUSES,
  ROLES,
  SYNC_STATUSES,
  WORK_UNITS,
  type BusinessDateInput
} from "@worklog/shared";

type JsonRecord = Record<string, unknown>;

export const roleEnum = pgEnum("role", ROLES);
export const workUnitEnum = pgEnum("work_unit", WORK_UNITS);
export const invitationStatusEnum = pgEnum(
  "invitation_status",
  INVITATION_STATUSES
);
export const syncStatusEnum = pgEnum("sync_status", SYNC_STATUSES);

export const syncEntityEnum = pgEnum("sync_entity_type", [
  "users",
  "companies",
  "company_members",
  "invitations",
  "workers",
  "work_logs",
  "backup_metadata"
]);

export const syncOperationEnum = pgEnum("sync_operation_type", [
  "CREATE",
  "UPDATE",
  "DELETE"
]);

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    phone: varchar("phone", { length: 32 }).notNull(),
    displayName: text("display_name"),
    passwordHash: text("password_hash").notNull(),
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
    sessionVersion: integer("session_version").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true })
  },
  (table) => ({
    phoneIdx: uniqueIndex("users_phone_idx").on(table.phone)
  })
);

export const smsVerificationCodes = pgTable(
  "sms_verification_codes",
  {
    id: text("id").primaryKey(),
    phone: varchar("phone", { length: 32 }).notNull(),
    codeHash: text("code_hash").notNull(),
    purpose: text("purpose").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    requestIp: text("request_ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull()
  },
  (table) => ({
    phonePurposeIdx: index("sms_codes_phone_purpose_idx").on(
      table.phone,
      table.purpose
    ),
    expiresAtIdx: index("sms_codes_expires_at_idx").on(table.expiresAt)
  })
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    tokenHash: text("token_hash").notNull(),
    sessionVersion: integer("session_version").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull()
  },
  (table) => ({
    tokenHashIdx: uniqueIndex("auth_sessions_token_hash_idx").on(table.tokenHash),
    userIdIdx: index("auth_sessions_user_id_idx").on(table.userId)
  })
);

export const authLoginFailures = pgTable("auth_login_failures", {
  phone: varchar("phone", { length: 32 }).primaryKey(),
  count: integer("count").notNull(),
  firstFailedAt: timestamp("first_failed_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull()
});

export const companies = pgTable(
  "companies",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    serverVersion: integer("server_version").notNull().default(1)
  },
  (table) => ({
    ownerUserIdIdx: index("companies_owner_user_id_idx").on(table.ownerUserId)
  })
);

export const companyMembers = pgTable(
  "company_members",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    role: roleEnum("role").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    serverVersion: integer("server_version").notNull().default(1)
  },
  (table) => ({
    companyUserIdx: uniqueIndex("company_members_company_user_idx").on(
      table.companyId,
      table.userId
    ),
    roleIdx: index("company_members_role_idx").on(table.companyId, table.role)
  })
);

export const invitations = pgTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    phone: varchar("phone", { length: 32 }).notNull(),
    role: roleEnum("role").notNull(),
    status: invitationStatusEnum("status").notNull(),
    invitedByUserId: text("invited_by_user_id")
      .notNull()
      .references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    serverVersion: integer("server_version").notNull().default(1)
  },
  (table) => ({
    companyPhoneIdx: index("invitations_company_phone_idx").on(
      table.companyId,
      table.phone
    ),
    statusIdx: index("invitations_status_idx").on(table.status)
  })
);

export const workers = pgTable(
  "workers",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    name: text("name").notNull(),
    phone: varchar("phone", { length: 32 }),
    ownerMemberId: text("owner_member_id").references(() => companyMembers.id),
    remark: text("remark"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    updatedBy: text("updated_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    serverVersion: integer("server_version").notNull().default(1)
  },
  (table) => ({
    companyIdx: index("workers_company_idx").on(table.companyId),
    ownerMemberIdx: index("workers_owner_member_idx").on(table.ownerMemberId),
    updatedAtIdx: index("workers_updated_at_idx").on(table.updatedAt)
  })
);

export const workLogs = pgTable(
  "work_logs",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    workerId: text("worker_id")
      .notNull()
      .references(() => workers.id),
    workDate: date("work_date", { mode: "string" })
      .$type<BusinessDateInput>()
      .notNull(),
    workUnit: workUnitEnum("work_unit").notNull(),
    remark: text("remark"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    updatedBy: text("updated_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    serverVersion: integer("server_version").notNull().default(1)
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
    updatedAtIdx: index("work_logs_updated_at_idx").on(table.updatedAt),
    activeWorkerDateIdx: uniqueIndex("work_logs_worker_date_active_idx")
      .on(table.workerId, table.workDate)
      .where(sql`deleted_at IS NULL`)
  })
);

export const workLogAuditEvents = pgTable(
  "work_log_audit_events",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    workLogId: text("work_log_id")
      .notNull()
      .references(() => workLogs.id),
    batchId: text("batch_id"),
    operatorId: text("operator_id")
      .notNull()
      .references(() => users.id),
    targetWorkerId: text("target_worker_id")
      .notNull()
      .references(() => workers.id),
    workDate: date("work_date", { mode: "string" })
      .$type<BusinessDateInput>()
      .notNull(),
    operationType: text("operation_type").$type<"CREATE" | "UPDATE" | "DELETE">().notNull(),
    beforeValue: jsonb("before_value").$type<Record<string, unknown> | null>(),
    afterValue: jsonb("after_value").$type<Record<string, unknown> | null>(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull()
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

export const syncOperations = pgTable(
  "sync_operations",
  {
    id: text("id").primaryKey(),
    clientMutationId: text("client_mutation_id").notNull(),
    companyId: text("company_id").references(() => companies.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    entityType: syncEntityEnum("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    operation: syncOperationEnum("operation").notNull(),
    payload: jsonb("payload").$type<JsonRecord>().notNull(),
    baseServerVersion: integer("base_server_version"),
    status: syncStatusEnum("status").notNull(),
    errorMessage: text("error_message"),
    resultPayload: jsonb("result_payload").$type<JsonRecord>(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull()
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

export const syncConflicts = pgTable(
  "sync_conflicts",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id").references(() => companies.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    entityType: syncEntityEnum("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    localPayload: jsonb("local_payload").$type<JsonRecord>().notNull(),
    serverPayload: jsonb("server_payload").$type<JsonRecord>().notNull(),
    baseServerVersion: integer("base_server_version"),
    serverVersion: integer("server_version"),
    reason: text("reason").notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull()
  },
  (table) => ({
    unresolvedIdx: index("sync_conflicts_unresolved_idx").on(table.resolvedAt),
    entityIdx: index("sync_conflicts_entity_idx").on(table.entityType, table.entityId)
  })
);

export const backupMetadata = pgTable(
  "backup_metadata",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id").references(() => companies.id),
    backupVersion: integer("backup_version").notNull(),
    storageKey: text("storage_key"),
    createdBy: text("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    entityCounts: jsonb("entity_counts").$type<JsonRecord>().notNull(),
    includesPendingSync: boolean("includes_pending_sync").notNull().default(false),
    restoreStatus: text("restore_status")
  },
  (table) => ({
    companyCreatedAtIdx: index("backup_metadata_company_created_at_idx").on(
      table.companyId,
      table.createdAt
    )
  })
);
