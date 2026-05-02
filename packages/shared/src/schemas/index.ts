import { z } from "zod";

import {
  INVITATION_STATUSES,
  Role,
  ROLES,
  SYNC_STATUSES,
  WORK_UNITS
} from "../domain/enums.js";

export const roleSchema = z.enum(ROLES);
export const invitationTargetRoleSchema = z.enum([
  Role.DEPUTY_BOSS,
  Role.TEAM_LEADER
]);
export const workUnitSchema = z.enum(WORK_UNITS);
export const invitationStatusSchema = z.enum(INVITATION_STATUSES);
export const syncStatusSchema = z.enum(SYNC_STATUSES);

export const idSchema = z.string().min(1);
export const businessDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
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

export const createWorkLogSchema = z.object({
  companyId: idSchema,
  workerId: idSchema,
  workDate: businessDateSchema,
  workUnit: workUnitSchema,
  remark: workLogRemarkSchema
});

export const updateWorkLogSchema = z
  .object({
    workDate: businessDateSchema.optional(),
    workUnit: workUnitSchema.optional(),
    remark: workLogRemarkSchema
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one work log field is required"
  });

export const workLogListFilterSchema = z.object({
  companyId: idSchema,
  workerId: idSchema.optional(),
  startDate: businessDateSchema.optional(),
  endDate: businessDateSchema.optional()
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

export const backupFileVersionSchema = z.literal(1);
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
      syncOperations: z.array(backupSyncOperationRecordSchema),
      syncConflicts: z.array(backupSyncConflictRecordSchema),
      backupMetadata: z.array(backupMetadataRecordSchema)
    })
  })
  .strict();

export type RoleInput = z.infer<typeof roleSchema>;
export type InvitationTargetRoleInput = z.infer<typeof invitationTargetRoleSchema>;
export type WorkUnitInput = z.infer<typeof workUnitSchema>;
export type InvitationStatusInput = z.infer<typeof invitationStatusSchema>;
export type SyncStatusInput = z.infer<typeof syncStatusSchema>;
export type BusinessDateInput = z.infer<typeof businessDateSchema>;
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
export type WorkLogListFilterInput = z.infer<typeof workLogListFilterSchema>;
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
export type BackupWorkerRecordInput = z.infer<typeof backupWorkerRecordSchema>;
export type BackupWorkLogRecordInput = z.infer<typeof backupWorkLogRecordSchema>;
export type BackupSyncOperationRecordInput = z.infer<
  typeof backupSyncOperationRecordSchema
>;
export type BackupSyncConflictRecordInput = z.infer<
  typeof backupSyncConflictRecordSchema
>;
export type BackupMetadataRecordInput = z.infer<typeof backupMetadataRecordSchema>;
