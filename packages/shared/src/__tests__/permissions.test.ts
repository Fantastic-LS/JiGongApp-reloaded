import { describe, expect, it } from "vitest";

import { Role } from "../domain/enums.js";
import {
  canAssignWorker,
  canCreateCompany,
  canCreateWorker,
  canCreateWorkLog,
  canDeleteWorkLog,
  canDeleteWorker,
  canEditWorkLog,
  canEditWorker,
  canExportAllData,
  canExportWorkerData,
  canChangeWorkerOwner,
  canInviteMemberRole,
  canInviteMember,
  canManageMember,
  canManageMemberRole,
  canPerformFullBackupRestore,
  canRemoveMemberRole,
  canRemoveMember,
  canViewWorker,
  getRoleCapabilities
} from "../permissions/index.js";

const ownerMemberId = "member-owner";
const otherMemberId = "member-other";

describe("permission helpers", () => {
  it("allows company creation only when the user has no active membership", () => {
    expect(canCreateCompany(false)).toBe(true);
    expect(canCreateCompany(true)).toBe(false);
  });

  it("allows MAIN_BOSS to manage members, workers, work logs, exports, and backup", () => {
    expect(canInviteMember(Role.MAIN_BOSS)).toBe(true);
    expect(canInviteMemberRole(Role.MAIN_BOSS, Role.DEPUTY_BOSS)).toBe(true);
    expect(canInviteMemberRole(Role.MAIN_BOSS, Role.TEAM_LEADER)).toBe(true);
    expect(canInviteMemberRole(Role.MAIN_BOSS, Role.MAIN_BOSS)).toBe(false);
    expect(canManageMember(Role.MAIN_BOSS)).toBe(true);
    expect(canManageMemberRole(Role.MAIN_BOSS, Role.DEPUTY_BOSS)).toBe(true);
    expect(canManageMemberRole(Role.MAIN_BOSS, Role.MAIN_BOSS)).toBe(false);
    expect(canRemoveMember(Role.MAIN_BOSS)).toBe(true);
    expect(canRemoveMemberRole(Role.MAIN_BOSS, Role.TEAM_LEADER)).toBe(true);
    expect(canRemoveMemberRole(Role.MAIN_BOSS, Role.MAIN_BOSS)).toBe(false);
    expect(canViewWorker(Role.MAIN_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canEditWorker(Role.MAIN_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canDeleteWorker(Role.MAIN_BOSS)).toBe(true);
    expect(canAssignWorker(Role.MAIN_BOSS)).toBe(true);
    expect(canChangeWorkerOwner(Role.MAIN_BOSS)).toBe(true);
    expect(canCreateWorker(Role.MAIN_BOSS, null, otherMemberId)).toBe(true);
    expect(canCreateWorker(Role.MAIN_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canCreateWorkLog(Role.MAIN_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canEditWorkLog(Role.MAIN_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canDeleteWorkLog(Role.MAIN_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canExportAllData(Role.MAIN_BOSS)).toBe(true);
    expect(canExportWorkerData(Role.MAIN_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canPerformFullBackupRestore(Role.MAIN_BOSS)).toBe(true);
    expect(getRoleCapabilities(Role.MAIN_BOSS).canInviteMember).toBe(true);
  });

  it("allows DEPUTY_BOSS business-wide access but blocks owner-level administration", () => {
    expect(canInviteMember(Role.DEPUTY_BOSS)).toBe(false);
    expect(canInviteMemberRole(Role.DEPUTY_BOSS, Role.TEAM_LEADER)).toBe(false);
    expect(canManageMember(Role.DEPUTY_BOSS)).toBe(false);
    expect(canManageMemberRole(Role.DEPUTY_BOSS, Role.TEAM_LEADER)).toBe(false);
    expect(canRemoveMember(Role.DEPUTY_BOSS)).toBe(false);
    expect(canRemoveMemberRole(Role.DEPUTY_BOSS, Role.TEAM_LEADER)).toBe(false);
    expect(canViewWorker(Role.DEPUTY_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canEditWorker(Role.DEPUTY_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canDeleteWorker(Role.DEPUTY_BOSS)).toBe(false);
    expect(canAssignWorker(Role.DEPUTY_BOSS)).toBe(false);
    expect(canChangeWorkerOwner(Role.DEPUTY_BOSS)).toBe(false);
    expect(canCreateWorker(Role.DEPUTY_BOSS, null, otherMemberId)).toBe(true);
    expect(canCreateWorker(Role.DEPUTY_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canCreateWorkLog(Role.DEPUTY_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canEditWorkLog(Role.DEPUTY_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canDeleteWorkLog(Role.DEPUTY_BOSS, ownerMemberId, otherMemberId)).toBe(true);
    expect(canExportAllData(Role.DEPUTY_BOSS)).toBe(false);
    expect(canExportWorkerData(Role.DEPUTY_BOSS, ownerMemberId, otherMemberId)).toBe(false);
    expect(canPerformFullBackupRestore(Role.DEPUTY_BOSS)).toBe(false);
    expect(getRoleCapabilities(Role.DEPUTY_BOSS).canManageMember).toBe(false);
  });

  it("limits TEAM_LEADER to owned workers and owned-worker work logs", () => {
    expect(canInviteMember(Role.TEAM_LEADER)).toBe(false);
    expect(canInviteMemberRole(Role.TEAM_LEADER, Role.DEPUTY_BOSS)).toBe(false);
    expect(canManageMember(Role.TEAM_LEADER)).toBe(false);
    expect(canManageMemberRole(Role.TEAM_LEADER, Role.DEPUTY_BOSS)).toBe(false);
    expect(canRemoveMember(Role.TEAM_LEADER)).toBe(false);
    expect(canRemoveMemberRole(Role.TEAM_LEADER, Role.DEPUTY_BOSS)).toBe(false);
    expect(canViewWorker(Role.TEAM_LEADER, ownerMemberId, ownerMemberId)).toBe(true);
    expect(canEditWorker(Role.TEAM_LEADER, ownerMemberId, ownerMemberId)).toBe(true);
    expect(canCreateWorkLog(Role.TEAM_LEADER, ownerMemberId, ownerMemberId)).toBe(true);
    expect(canCreateWorker(Role.TEAM_LEADER, ownerMemberId, ownerMemberId)).toBe(true);
    expect(canCreateWorker(Role.TEAM_LEADER, ownerMemberId, otherMemberId)).toBe(false);
    expect(canCreateWorker(Role.TEAM_LEADER, null, ownerMemberId)).toBe(false);
    expect(canEditWorkLog(Role.TEAM_LEADER, ownerMemberId, ownerMemberId)).toBe(true);
    expect(canDeleteWorkLog(Role.TEAM_LEADER, ownerMemberId, ownerMemberId)).toBe(false);
    expect(canViewWorker(Role.TEAM_LEADER, ownerMemberId, otherMemberId)).toBe(false);
    expect(canEditWorker(Role.TEAM_LEADER, ownerMemberId, otherMemberId)).toBe(false);
    expect(canCreateWorkLog(Role.TEAM_LEADER, ownerMemberId, otherMemberId)).toBe(false);
    expect(canEditWorkLog(Role.TEAM_LEADER, ownerMemberId, otherMemberId)).toBe(false);
    expect(canDeleteWorker(Role.TEAM_LEADER)).toBe(false);
    expect(canAssignWorker(Role.TEAM_LEADER)).toBe(false);
    expect(canChangeWorkerOwner(Role.TEAM_LEADER)).toBe(false);
    expect(canExportAllData(Role.TEAM_LEADER)).toBe(false);
    expect(canExportWorkerData(Role.TEAM_LEADER, ownerMemberId, ownerMemberId)).toBe(false);
    expect(canPerformFullBackupRestore(Role.TEAM_LEADER)).toBe(false);
    expect(getRoleCapabilities(Role.TEAM_LEADER).canExportAllData).toBe(false);
  });

  it("does not treat unassigned workers as TEAM_LEADER-owned", () => {
    expect(canViewWorker(Role.TEAM_LEADER, null, ownerMemberId)).toBe(false);
    expect(canViewWorker(Role.TEAM_LEADER, ownerMemberId, null)).toBe(false);
  });
});
