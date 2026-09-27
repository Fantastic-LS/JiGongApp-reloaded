import { z } from "zod";

import {
  INVITATION_STATUSES,
  Role,
  ROLES,
  SYNC_STATUSES,
  WORK_UNITS
} from "../domain/enums.js";
import { isHistoricalBusinessDate } from "../workdays/index.js";

export const roleSchema = z.enum(ROLES);
export const invitationTargetRoleSchema = z.enum([
  Role.DEPUTY_BOSS,
  Role.TEAM_LEADER
]);
export const workUnitSchema = z.enum(WORK_UNITS);
export const invitationStatusSchema = z.enum(INVITATION_STATUSES);
export const syncStatusSchema = z.enum(SYNC_STATUSES);

export const idSchema = z.string().min(1);
export const businessDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const day = Number(value.slice(8, 10));
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "必须是有效的 YYYY-MM-DD 日期");
export const businessMonthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .refine((value) => {
    const month = Number(value.slice(5, 7));
    return month >= 1 && month <= 12;
  });
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?\d{6,20}$/);
export const passwordSchema = z.string().min(8).max(128);
export const verificationCodeSchema = z.string().regex(/^\d{6}$/);
export const verificationCodePurposeSchema = z.enum([
  "LOGIN",
  "REGISTER",
  "RESET_PASSWORD"
]);

export const sendVerificationCodeSchema = z.object({
  phone: phoneSchema,
  purpose: verificationCodePurposeSchema.default("LOGIN")
});

export const loginByCodeSchema = z.object({
  phone: phoneSchema,
  code: verificationCodeSchema
});

export const loginByPasswordSchema = z.object({
  phone: phoneSchema,
  password: passwordSchema
});

export const registerWithPasswordSchema = z.object({
  phone: phoneSchema,
  code: verificationCodeSchema,
  password: passwordSchema
});

export const resetPasswordSchema = z.object({
  phone: phoneSchema,
  code: verificationCodeSchema,
  newPassword: passwordSchema
});

export const changePasswordSchema = z.object({
  currentPassword: passwordSchema,
  newPassword: passwordSchema
});

export const companyNameSchema = z.string().trim().min(1).max(80);

export const createCompanySchema = z.object({
  name: companyNameSchema
});

export const inviteMemberSchema = z.object({
  companyId: idSchema,
  phone: phoneSchema,
  role: invitationTargetRoleSchema
});

export const updateMemberRoleSchema = z.object({
  role: invitationTargetRoleSchema
});

export const nullableOwnerMemberIdSchema = idSchema.nullable().optional();

export const workerNameSchema = z.string().trim().min(1).max(80);
export const workerPhoneSchema = z
  .string()
  .trim()
  .max(32)
  .optional()
  .transform((value) => (value ? value : null));
export const workerRemarkSchema = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((value) => (value ? value : null));

export const createWorkerSchema = z.object({
  companyId: idSchema,
  name: workerNameSchema,
  phone: workerPhoneSchema,
  ownerMemberId: nullableOwnerMemberIdSchema,
  remark: workerRemarkSchema
});

export const updateWorkerSchema = z
  .object({
    name: workerNameSchema.optional(),
    phone: workerPhoneSchema,
    ownerMemberId: nullableOwnerMemberIdSchema,
    remark: workerRemarkSchema
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one worker field is required"
  });

export const workerListFilterSchema = z.object({
  companyId: idSchema,
  search: z.string().trim().max(80).optional(),
  ownerMemberId: z.union([idSchema, z.literal("UNASSIGNED")]).optional()
});

export const workLogRemarkSchema = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((value) => (value ? value : null));

export const workLogCorrectionReasonSchema = z
  .string()
  .trim()
  .min(5, "补记原因至少填写 5 个有效字符")
  .max(500, "补记原因不能超过 500 个字符");

export const workLogAuditOperationSchema = z.enum(["CREATE", "UPDATE", "DELETE"]);
export const workLogAuditValueSchema = z.object({
  workDate: businessDateSchema,
  workUnit: workUnitSchema,
  remark: z.string().nullable()
});

export const workLogAuditEventSchema = z.object({
  id: idSchema,
  companyId: idSchema,
  workLogId: idSchema,
  batchId: idSchema.nullable(),
  operatorId: idSchema,
  targetWorkerId: idSchema,
  workDate: businessDateSchema,
  operationType: workLogAuditOperationSchema,
  beforeValue: workLogAuditValueSchema.nullable(),
  afterValue: workLogAuditValueSchema.nullable(),
  reason: z.string().nullable(),
  createdAt: z.string().min(1)
});

export const workLogAuditSyncMetaSchema = z.object({
  id: idSchema,
  batchId: idSchema.nullable().optional(),
  reason: z.string().nullable().optional()
});

export const createWorkLogSchema = z
  .object({
    companyId: idSchema,
    workerId: idSchema,
    workDate: businessDateSchema,
    workUnit: workUnitSchema,
    remark: workLogRemarkSchema,
    correctionReason: workLogCorrectionReasonSchema.optional()
  })
  .superRefine((value, ctx) => {
    if (isHistoricalBusinessDate(value.workDate) && !value.correctionReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["correctionReason"],
        message: "历史日期补记必须填写原因"
      });
    }
  });

export const updateWorkLogSchema = z
  .object({
    workDate: businessDateSchema.optional(),
    workUnit: workUnitSchema.optional(),
    remark: workLogRemarkSchema,
    correctionReason: workLogCorrectionReasonSchema.optional()
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one work log field is required"
  });

export const deleteWorkLogSchema = z.object({
  correctionReason: workLogCorrectionReasonSchema
});

export const batchCreateWorkLogsSchema = z
  .object({
    companyId: idSchema,
    workerIds: z.array(idSchema).min(1).max(200),
    workDates: z.array(businessDateSchema).min(1).max(31),
    workUnit: workUnitSchema,
    remark: workLogRemarkSchema,
    correctionReason: workLogCorrectionReasonSchema
  })
  .superRefine((value, ctx) => {
    if (new Set(value.workerIds).size !== value.workerIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["workerIds"],
        message: "工人列表不能包含重复项"
      });
    }
    if (new Set(value.workDates).size !== value.workDates.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["workDates"],
        message: "日期列表不能包含重复项"
      });
    }
    if (value.workerIds.length * value.workDates.length > 500) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["workDates"],
        message: "单次批量记工最多处理 500 条记录"
      });
    }
  });

export const workLogAuditListFilterSchema = z.object({
  companyId: idSchema,
  workerId: idSchema.optional()
});

export const workLogListFilterSchema = z.object({
  companyId: idSchema,
  workerId: idSchema.optional(),
  startDate: businessDateSchema.optional(),
  endDate: businessDateSchema.optional()
});

export const statisticsDashboardQuerySchema = z.object({
  companyId: idSchema,
  businessDate: businessDateSchema.optional()
});

export const workerStatisticsQuerySchema = z.object({
  startDate: businessDateSchema.optional(),
  endDate: businessDateSchema.optional()
});

export const monthlySummaryQuerySchema = z.object({
  companyId: idSchema,
  month: businessMonthSchema.optional()
});

export const exportScopeSchema = z.enum(["ALL_WORKERS", "SINGLE_WORKER"]);

export const workLogExportRequestSchema = z
  .object({
    companyId: idSchema,
    scope: exportScopeSchema,
    workerId: idSchema.optional(),
    startDate: businessDateSchema.optional(),
    endDate: businessDateSchema.optional()
  })
  .superRefine((value, ctx) => {
    if (value.scope === "SINGLE_WORKER" && !value.workerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["workerId"],
        message: "workerId is required when scope is SINGLE_WORKER"
      });
    }

    if (value.startDate && value.endDate && value.startDate > value.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "endDate must be greater than or equal to startDate"
      });
    }
  });

export const workUnitLogSchema = z.object({
  workUnit: workUnitSchema
});

export const syncEntityTypeSchema = z.enum(["workers", "work_logs"]);
export const syncOperationTypeSchema = z.enum(["CREATE", "UPDATE", "DELETE"]);
export const syncMutationPayloadSchema = z.record(z.unknown());
export const syncMutationSchema = z.object({
  clientMutationId: idSchema,
  companyId: idSchema,
  entityType: syncEntityTypeSchema,
  entityId: idSchema,
  operation: syncOperationTypeSchema,
  payload: syncMutationPayloadSchema,
  baseServerVersion: z.number().int().nonnegative().nullable().optional()
});
export const syncPushRequestSchema = z.object({
  companyId: idSchema,
  mutations: z.array(syncMutationSchema).max(50)
});
export const syncPullQuerySchema = z.object({
  companyId: idSchema,
  since: z.string().optional()
});
export const syncMutationResultStatusSchema = z.enum([
  "APPLIED",
  "DUPLICATE",
  "FAILED",
  "CONFLICT"
]);
export const syncMutationResultSchema = z.object({
  clientMutationId: idSchema,
  entityType: syncEntityTypeSchema,
  entityId: idSchema,
  status: syncMutationResultStatusSchema,
  serverVersion: z.number().int().nonnegative().nullable(),
  serverRecord: z.record(z.unknown()).nullable().optional(),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional()
});
export const syncPushResponseSchema = z.object({
  results: z.array(syncMutationResultSchema),
  serverTime: z.string()
});

const isoDateTimeSchema = z.string().min(1);
const nullableTextSchema = z.string().nullable();
const jsonRecordSchema = z.record(z.unknown());

export const backupFileVersionSchema = z.union([z.literal(1), z.literal(2)]);
export const backupRestoreModeSchema = z.literal("LOCAL_REPLACE_NO_CLOUD_PUSH");

export const backupCompanySnapshotSchema = z.object({
  id: idSchema,
  name: z.string().min(1)
});

export const backupMemberSnapshotSchema = z.object({
  id: idSchema,
  companyId: idSchema,
  userId: idSchema,
  phone: z.string(),
  role: roleSchema,
  joinedAt: isoDateTimeSchema
});

export const backupWorkerRecordSchema = z
  .object({
    id: idSchema,
    company_id: idSchema,
    name: z.string().min(1),
    phone: nullableTextSchema,
    owner_member_id: nullableTextSchema,
    remark: nullableTextSchema,
    created_by: idSchema,
    updated_by: idSchema,
    created_at: isoDateTimeSchema,
    updated_at: isoDateTimeSchema,
    deleted_at: isoDateTimeSchema.nullable(),
    server_version: z.number().int().nonnegative(),
    sync_status: syncStatusSchema
  })
  .strict();

export const backupWorkLogRecordSchema = z
  .object({
    id: idSchema,
    company_id: idSchema,
    worker_id: idSchema,
    work_date: businessDateSchema,
    work_unit: workUnitSchema,
    remark: nullableTextSchema,
    created_by: idSchema,
    updated_by: idSchema,
    created_at: isoDateTimeSchema,
    updated_at: isoDateTimeSchema,
    deleted_at: isoDateTimeSchema.nullable(),
    server_version: z.number().int().nonnegative(),
    sync_status: syncStatusSchema
  })
  .strict();

export const backupWorkLogAuditEventRecordSchema = z
  .object({
    id: idSchema,
    company_id: idSchema,
    work_log_id: idSchema,
    batch_id: nullableTextSchema,
    operator_id: idSchema,
    target_worker_id: idSchema,
    work_date: businessDateSchema,
    operation_type: workLogAuditOperationSchema,
    before_value: workLogAuditValueSchema.nullable(),
    after_value: workLogAuditValueSchema.nullable(),
    reason: nullableTextSchema,
    created_at: isoDateTimeSchema
  })
  .strict();

export const backupSyncOperationRecordSchema = z
  .object({
    id: idSchema,
    client_mutation_id: idSchema,
    company_id: idSchema.nullable(),
    entity_type: z.string().min(1),
    entity_id: idSchema,
    operation: z.enum(["CREATE", "UPDATE", "DELETE"]),
    payload: jsonRecordSchema,
    base_server_version: z.number().int().nonnegative().nullable(),
    status: syncStatusSchema,
    error_message: nullableTextSchema,
    attempt_count: z.number().int().nonnegative(),
    last_attempt_at: isoDateTimeSchema.nullable(),
    created_at: isoDateTimeSchema,
    updated_at: isoDateTimeSchema
  })
  .strict();

export const backupSyncConflictRecordSchema = z
  .object({
    id: idSchema,
    company_id: idSchema.nullable(),
    entity_type: z.string().min(1),
    entity_id: idSchema,
    local_payload: jsonRecordSchema,
    server_payload: jsonRecordSchema,
    base_server_version: z.number().int().nonnegative().nullable(),
    server_version: z.number().int().nonnegative().nullable(),
    reason: z.string().min(1),
    resolved_at: isoDateTimeSchema.nullable(),
    created_at: isoDateTimeSchema,
    updated_at: isoDateTimeSchema
  })
  .strict();

export const backupMetadataRecordSchema = z
  .object({
    id: idSchema,
    company_id: idSchema.nullable(),
    backup_version: z.number().int().nonnegative(),
    file_name: nullableTextSchema,
    created_by: idSchema.nullable(),
    created_at: isoDateTimeSchema,
    entity_counts: jsonRecordSchema,
    includes_pending_sync: z.boolean(),
    restore_status: nullableTextSchema
  })
  .strict();

export const localBackupFileSchema = z
  .object({
    format: z.literal("worklog-local-backup"),
    version: backupFileVersionSchema,
    createdAt: isoDateTimeSchema,
    restoreMode: backupRestoreModeSchema,
    app: z.object({
      name: z.literal("worklog-platform"),
      schemaVersion: z.number().int().nonnegative()
    }),
    company: backupCompanySnapshotSchema,
    members: z.array(backupMemberSnapshotSchema),
    metadata: z.object({
      exportedByUserId: idSchema,
      exportedByMemberId: idSchema,
      exportedByRole: roleSchema,
      excludesCredentials: z.literal(true)
    }),
    data: z.object({
      workers: z.array(backupWorkerRecordSchema),
      workLogs: z.array(backupWorkLogRecordSchema),
      workLogAuditEvents: z.array(backupWorkLogAuditEventRecordSchema).default([]),
      syncOperations: z.array(backupSyncOperationRecordSchema),
      syncConflicts: z.array(backupSyncConflictRecordSchema),
      backupMetadata: z.array(backupMetadataRecordSchema)
    })
  })
  .strict();

export const backupExportRequestSchema = z.object({
  companyId: idSchema
});

export const backupPreviewRequestSchema = z.object({
  backup: localBackupFileSchema
});

export const backupRestoreRequestSchema = z.object({
  companyId: idSchema,
  confirm: z.literal(true),
  backup: localBackupFileSchema
});

export type RoleInput = z.infer<typeof roleSchema>;
export type InvitationTargetRoleInput = z.infer<typeof invitationTargetRoleSchema>;
export type WorkUnitInput = z.infer<typeof workUnitSchema>;
export type InvitationStatusInput = z.infer<typeof invitationStatusSchema>;
export type SyncStatusInput = z.infer<typeof syncStatusSchema>;
export type BusinessDateInput = z.infer<typeof businessDateSchema>;
export type BusinessMonthInput = z.infer<typeof businessMonthSchema>;
export type VerificationCodePurposeInput = z.infer<
  typeof verificationCodePurposeSchema
>;
export type SendVerificationCodeInput = z.infer<typeof sendVerificationCodeSchema>;
export type LoginByCodeInput = z.infer<typeof loginByCodeSchema>;
export type LoginByPasswordInput = z.infer<typeof loginByPasswordSchema>;
export type RegisterWithPasswordInput = z.infer<typeof registerWithPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type CreateWorkerInput = z.infer<typeof createWorkerSchema>;
export type UpdateWorkerInput = z.infer<typeof updateWorkerSchema>;
export type WorkerListFilterInput = z.infer<typeof workerListFilterSchema>;
export type CreateWorkLogInput = z.infer<typeof createWorkLogSchema>;
export type UpdateWorkLogInput = z.infer<typeof updateWorkLogSchema>;
export type DeleteWorkLogInput = z.infer<typeof deleteWorkLogSchema>;
export type BatchCreateWorkLogsInput = z.infer<typeof batchCreateWorkLogsSchema>;
export type WorkLogAuditEventInput = z.infer<typeof workLogAuditEventSchema>;
export type WorkLogAuditSyncMetaInput = z.infer<typeof workLogAuditSyncMetaSchema>;
export type WorkLogAuditListFilterInput = z.infer<typeof workLogAuditListFilterSchema>;
export type WorkLogListFilterInput = z.infer<typeof workLogListFilterSchema>;
export type StatisticsDashboardQueryInput = z.infer<typeof statisticsDashboardQuerySchema>;
export type WorkerStatisticsQueryInput = z.infer<typeof workerStatisticsQuerySchema>;
export type MonthlySummaryQueryInput = z.infer<typeof monthlySummaryQuerySchema>;
export type ExportScopeInput = z.infer<typeof exportScopeSchema>;
export type WorkLogExportRequestInput = z.infer<typeof workLogExportRequestSchema>;
export type WorkUnitLogInput = z.infer<typeof workUnitLogSchema>;
export type SyncEntityTypeInput = z.infer<typeof syncEntityTypeSchema>;
export type SyncOperationTypeInput = z.infer<typeof syncOperationTypeSchema>;
export type SyncMutationInput = z.infer<typeof syncMutationSchema>;
export type SyncPushRequestInput = z.infer<typeof syncPushRequestSchema>;
export type SyncPullQueryInput = z.infer<typeof syncPullQuerySchema>;
export type SyncMutationResultStatusInput = z.infer<
  typeof syncMutationResultStatusSchema
>;
export type SyncMutationResultInput = z.infer<typeof syncMutationResultSchema>;
export type SyncPushResponseInput = z.infer<typeof syncPushResponseSchema>;
export type LocalBackupFileInput = z.infer<typeof localBackupFileSchema>;
export type BackupExportRequestInput = z.infer<typeof backupExportRequestSchema>;
export type BackupPreviewRequestInput = z.infer<typeof backupPreviewRequestSchema>;
export type BackupRestoreRequestInput = z.infer<typeof backupRestoreRequestSchema>;
export type BackupWorkerRecordInput = z.infer<typeof backupWorkerRecordSchema>;
export type BackupWorkLogRecordInput = z.infer<typeof backupWorkLogRecordSchema>;
export type BackupWorkLogAuditEventRecordInput = z.infer<
  typeof backupWorkLogAuditEventRecordSchema
>;
export type BackupSyncOperationRecordInput = z.infer<
  typeof backupSyncOperationRecordSchema
>;
export type BackupSyncConflictRecordInput = z.infer<
  typeof backupSyncConflictRecordSchema
>;
export type BackupMetadataRecordInput = z.infer<typeof backupMetadataRecordSchema>;
