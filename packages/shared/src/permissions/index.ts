import { Role, type Role as RoleValue } from "../domain/enums.js";

export type PermissionDecision = {
  allowed: boolean;
  reason?: string;
};

export function allow(): PermissionDecision {
  return { allowed: true };
}

export function deny(reason: string): PermissionDecision {
  return { allowed: false, reason };
}

type MemberId = string | null | undefined;

function isBossRole(role: RoleValue): boolean {
  return role === Role.MAIN_BOSS || role === Role.DEPUTY_BOSS;
}

function ownsWorker(
  workerOwnerId: MemberId,
  currentMemberId: MemberId
): boolean {
  return Boolean(workerOwnerId && currentMemberId && workerOwnerId === currentMemberId);
}

export function canCreateCompany(hasActiveCompanyMembership: boolean): boolean {
  return !hasActiveCompanyMembership;
}

export function canInviteMember(role: RoleValue): boolean {
  return role === Role.MAIN_BOSS;
}

export function canInviteMemberRole(role: RoleValue, targetRole: RoleValue): boolean {
  return canInviteMember(role) && targetRole !== Role.MAIN_BOSS;
}

export function canManageMember(role: RoleValue): boolean {
  return role === Role.MAIN_BOSS;
}

export function canManageMemberRole(role: RoleValue, targetRole: RoleValue): boolean {
  return canManageMember(role) && targetRole !== Role.MAIN_BOSS;
}

export function canRemoveMember(role: RoleValue): boolean {
  return role === Role.MAIN_BOSS;
}

export function canRemoveMemberRole(role: RoleValue, targetRole: RoleValue): boolean {
  return canRemoveMember(role) && targetRole !== Role.MAIN_BOSS;
}

export function canAcceptInvitation(): boolean {
  return true;
}

export function canViewWorker(
  role: RoleValue,
  workerOwnerId: MemberId,
  currentMemberId: MemberId
): boolean {
  return isBossRole(role) || ownsWorker(workerOwnerId, currentMemberId);
}

export function canEditWorker(
  role: RoleValue,
  workerOwnerId: MemberId,
  currentMemberId: MemberId
): boolean {
  return canViewWorker(role, workerOwnerId, currentMemberId);
}

export function canDeleteWorker(role: RoleValue): boolean {
  return role === Role.MAIN_BOSS;
}

export function canAssignWorker(role: RoleValue): boolean {
  return role === Role.MAIN_BOSS;
}

export function canCreateWorker(
  role: RoleValue,
  requestedOwnerMemberId: MemberId,
  currentMemberId: MemberId
): boolean {
  if (isBossRole(role)) {
    return true;
  }

  return ownsWorker(requestedOwnerMemberId, currentMemberId);
}

export function canChangeWorkerOwner(role: RoleValue): boolean {
  return canAssignWorker(role);
}

export function canCreateWorkLog(
  role: RoleValue,
  workerOwnerId: MemberId,
  currentMemberId: MemberId
): boolean {
  return isBossRole(role) || ownsWorker(workerOwnerId, currentMemberId);
}

export function canEditWorkLog(
  role: RoleValue,
  workerOwnerId: MemberId,
  currentMemberId: MemberId
): boolean {
  return canCreateWorkLog(role, workerOwnerId, currentMemberId);
}

export function canDeleteWorkLog(
  role: RoleValue,
  workerOwnerId: MemberId,
  currentMemberId: MemberId
): boolean {
  return isBossRole(role) && canViewWorker(role, workerOwnerId, currentMemberId);
}

export function canExportAllData(role: RoleValue): boolean {
  return role === Role.MAIN_BOSS;
}

export function canExportWorkerData(
  role: RoleValue,
  workerOwnerId: MemberId,
  currentMemberId: MemberId
): boolean {
  return canExportAllData(role) && canViewWorker(role, workerOwnerId, currentMemberId);
}

export function canPerformFullBackupRestore(role: RoleValue): boolean {
  return role === Role.MAIN_BOSS;
}

export function getRoleCapabilities(role: RoleValue) {
  return {
    canInviteMember: canInviteMember(role),
    canManageMember: canManageMember(role),
    canRemoveMember: canRemoveMember(role),
    canCreateWorker: isBossRole(role) || role === Role.TEAM_LEADER,
    canDeleteWorker: canDeleteWorker(role),
    canAssignWorker: canAssignWorker(role),
    canChangeWorkerOwner: canChangeWorkerOwner(role),
    canExportAllData: canExportAllData(role),
    canPerformFullBackupRestore: canPerformFullBackupRestore(role)
  };
}
