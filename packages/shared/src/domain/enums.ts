export const Role = {
  MAIN_BOSS: "MAIN_BOSS",
  DEPUTY_BOSS: "DEPUTY_BOSS",
  TEAM_LEADER: "TEAM_LEADER"
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export const ROLES = [
  Role.MAIN_BOSS,
  Role.DEPUTY_BOSS,
  Role.TEAM_LEADER
] as const;

export const WorkUnit = {
  HALF_DAY: "HALF_DAY",
  FULL_DAY: "FULL_DAY",
  OVERTIME_HALF_DAY: "OVERTIME_HALF_DAY"
} as const;

export type WorkUnit = (typeof WorkUnit)[keyof typeof WorkUnit];

export const WORK_UNITS = [
  WorkUnit.HALF_DAY,
  WorkUnit.FULL_DAY,
  WorkUnit.OVERTIME_HALF_DAY
] as const;

export const InvitationStatus = {
  PENDING: "PENDING",
  ACCEPTED: "ACCEPTED",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED"
} as const;

export type InvitationStatus =
  (typeof InvitationStatus)[keyof typeof InvitationStatus];

export const INVITATION_STATUSES = [
  InvitationStatus.PENDING,
  InvitationStatus.ACCEPTED,
  InvitationStatus.EXPIRED,
  InvitationStatus.CANCELLED
] as const;

export const SyncStatus = {
  LOCAL_ONLY: "LOCAL_ONLY",
  PENDING: "PENDING",
  SYNCED: "SYNCED",
  FAILED: "FAILED",
  CONFLICT: "CONFLICT"
} as const;

export type SyncStatus = (typeof SyncStatus)[keyof typeof SyncStatus];

export const SYNC_STATUSES = [
  SyncStatus.LOCAL_ONLY,
  SyncStatus.PENDING,
  SyncStatus.SYNCED,
  SyncStatus.FAILED,
  SyncStatus.CONFLICT
] as const;
